import base64
import json
import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlparse

import httpx
from fastapi.testclient import TestClient
from openai import OpenAI

from backend.agent import run_learning_agent
from backend.ai_client import configured_model, create_ai_client
from backend.knowledge import search_knowledge
from backend.main import (
    QUESTIONS,
    PlanGenerateInput,
    _build_grounded_plan,
    _grade_written_with_openai,
    _validate_plan,
    create_app,
)


class DevCoachFlowTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        app = create_app(Path(self.temp_dir.name) / "test.db")
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        self.temp_dir.cleanup()

    def test_artseller_intro_is_served_from_frontend(self):
        response = self.client.get("/api/artseller-intro")

        self.assertEqual(response.status_code, 200)
        self.assertIn("Odyssey DevCoach", response.text)
        self.assertIn("Binary Passage", response.text)

    def signup(self, email="learner@example.com"):
        return self.client.post(
            "/api/auth/signup",
            json={
                "email": email,
                "password": "correct-horse-42",
                "terms_agreed": True,
                "privacy_agreed": True,
            },
        )

    def profile(self):
        return self.client.post(
            "/api/profiles",
            json={
                "nickname": "Learner",
                "learning_goal": "AI Agent 웹서비스 개발",
                "self_assessed_level": "beginner",
                "interest_skills": ["Python", "FastAPI"],
                "weekly_hours": 8,
                "duration_weeks": 4,
                "github_username": "",
                "learning_notes": "",
            },
        )

    def test_board_posts_require_auth_and_enforce_ownership_and_admin_roles(self):
        self.assertEqual(
            self.client.get("/api/board?category=community").status_code, 401
        )
        self.signup()
        first_user_id = self.client.get("/api/auth/me").json()["id"]
        payload = {"category": "community", "title": "첫 글", "content": "게시판 내용"}
        self.assertEqual(
            self.client.post(
                "/api/board",
                json={**payload, "category": "announcement"},
            ).status_code,
            403,
        )
        created = self.client.post("/api/board", json=payload)
        self.assertEqual(created.status_code, 201, created.text)
        post_id = created.json()["id"]
        self.assertEqual(
            self.client.patch(
                f"/api/board/{post_id}",
                json={"title": "작성자 수정", "content": "수정된 게시판 내용"},
            ).status_code,
            200,
        )
        own_delete_id = self.client.post(
            "/api/board", json={**payload, "title": "작성자 삭제"}
        ).json()["id"]
        self.assertEqual(
            self.client.delete(f"/api/board/{own_delete_id}").status_code, 204
        )
        self.assertEqual(
            self.client.get("/api/board?category=community").json()[0]["id"], post_id
        )
        self.client.post("/api/auth/logout")

        self.signup("other@example.com")
        other_post_id = self.client.post(
            "/api/board", json={**payload, "title": "다른 사용자의 글"}
        ).json()["id"]
        self.assertEqual(
            self.client.patch(
                f"/api/board/{post_id}",
                json={"title": "변경 시도", "content": "다른 사용자의 글"},
            ).status_code,
            403,
        )
        self.assertEqual(self.client.delete(f"/api/board/{post_id}").status_code, 403)
        self.client.post("/api/auth/logout")

        self.client.post(
            "/api/auth/login",
            json={"email": "learner@example.com", "password": "correct-horse-42"},
        )
        with self.client.app.state.connect() as db:
            db.execute("UPDATE users SET role='admin' WHERE id=?", (first_user_id,))
        announcement = self.client.post(
            "/api/board",
            json={"category": "announcement", "title": "공지", "content": "안내"},
        )
        self.assertEqual(announcement.status_code, 201, announcement.text)
        with self.client.app.state.connect() as db:
            db.execute("UPDATE users SET role='learner' WHERE id=?", (first_user_id,))
        self.assertEqual(
            self.client.patch(
                f"/api/board/{announcement.json()['id']}",
                json={"title": "비관리자 수정", "content": "수정 불가"},
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.delete(f"/api/board/{announcement.json()['id']}").status_code,
            403,
        )
        with self.client.app.state.connect() as db:
            db.execute("UPDATE users SET role='admin' WHERE id=?", (first_user_id,))
        self.assertEqual(
            self.client.patch(
                f"/api/board/{announcement.json()['id']}",
                json={"title": "관리자 수정", "content": "관리자 수정 내용"},
            ).status_code,
            200,
        )
        self.assertEqual(
            self.client.delete(f"/api/board/{announcement.json()['id']}").status_code,
            204,
        )
        self.assertEqual(
            self.client.delete(f"/api/board/{other_post_id}").status_code, 204
        )
        self.assertEqual(
            self.client.patch(
                f"/api/board/{post_id}",
                json={"title": "수정된 글", "content": "관리자 수정"},
            ).status_code,
            200,
        )

    def test_published_mission_submission_and_completion_are_user_scoped(self):
        self.assertEqual(self.signup().status_code, 201)
        user_id = self.client.get("/api/auth/me").json()["id"]
        with self.client.app.state.connect() as db:
            for mission_id, status in (("mission-1", "published"), ("draft", "draft")):
                db.execute(
                    "INSERT INTO missions(id,mission_no,title,description,requirements,"
                    "evaluation_criteria,start_week,end_week,status,created_by,created_at,updated_at) "
                    "VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        mission_id,
                        1 if status == "published" else 2,
                        "미션",
                        "설명",
                        "요구사항",
                        '["테스트"]',
                        1,
                        2,
                        status,
                        user_id,
                        "now",
                        "now",
                    ),
                )
        missions = self.client.get("/api/missions?week=1").json()
        self.assertEqual([mission["id"] for mission in missions], ["mission-1"])
        self.assertEqual(missions[0]["evaluation_criteria"], ["테스트"])
        self.assertEqual(self.client.get("/api/missions?week=3").json(), [])
        self.assertEqual(
            self.client.post(
                "/api/missions/mission-1/completion-request",
                json={"completion_criteria_confirmed": True},
            ).status_code,
            404,
        )
        self.assertEqual(
            self.client.post(
                "/api/missions/mission-1/submissions", json={"explanation": "결과"}
            ).status_code,
            422,
        )
        self.assertEqual(
            self.client.post(
                "/api/missions/draft/submissions",
                json={"github_url": "https://github.com/learner/project"},
            ).status_code,
            404,
        )
        submission = self.client.post(
            "/api/missions/mission-1/submissions",
            json={
                "github_url": "https://github.com/learner/project",
                "explanation": "결과",
            },
        )
        self.assertEqual(submission.status_code, 201, submission.text)
        self.assertEqual(submission.json()["attempt_no"], 1)
        self.client.post("/api/auth/logout")
        self.signup("other@example.com")
        self.assertIsNone(
            self.client.get("/api/missions?week=1").json()[0]["latest_submission"]
        )
        self.assertEqual(
            self.client.post(
                "/api/missions/mission-1/completion-request",
                json={"completion_criteria_confirmed": True},
            ).status_code,
            404,
        )
        self.client.post("/api/auth/logout")
        self.client.post(
            "/api/auth/login",
            json={"email": "learner@example.com", "password": "correct-horse-42"},
        )
        completed = self.client.post(
            "/api/missions/mission-1/completion-request",
            json={"completion_criteria_confirmed": True},
        )
        self.assertEqual(completed.json()["status"], "completed")
        self.assertEqual(
            self.client.get("/api/missions?week=1").json()[0]["latest_submission"][
                "status"
            ],
            "completed",
        )

    def test_announcement_attachment_limits_and_permissions(self):
        self.signup()
        user_id = self.client.get("/api/auth/me").json()["id"]
        with self.client.app.state.connect() as db:
            db.execute("UPDATE users SET role='admin' WHERE id=?", (user_id,))
        post = self.client.post(
            "/api/board",
            json={"category": "announcement", "title": "공지", "content": "내용"},
        ).json()
        path = f"/api/board/{post['id']}/attachments"
        stored = {}
        store = SimpleNamespace(
            put=lambda key, content: stored.update({key: content}),
            get=lambda key, limit: stored[key],
            delete=lambda key: stored.pop(key, None),
        )
        with patch("backend.main.get_attachment_store", return_value=store):
            self.assertEqual(
                self.client.post(
                    path,
                    params={"filename": "large.txt"},
                    content=b"x" * (2 * 1024 * 1024 + 1),
                ).status_code,
                413,
            )
            first = self.client.post(
                path, params={"filename": "first.txt"}, content=b"x" * (2 * 1024 * 1024)
            )
            self.assertEqual(first.status_code, 201)
            second = self.client.post(
                path, params={"filename": "second.txt"}, content=b"second"
            )
            self.assertEqual(second.status_code, 201)
            with self.client.app.state.connect() as db:
                slots = db.execute(
                    "SELECT slot FROM board_attachments WHERE post_id=? ORDER BY slot",
                    (post["id"],),
                ).fetchall()
            self.assertEqual([item["slot"] for item in slots], [1, 2])
            self.assertEqual(
                self.client.post(
                    path, params={"filename": "third.txt"}, content=b"third"
                ).status_code,
                409,
            )
            self.assertEqual(len(stored), 2)
            self.assertEqual(
                len(
                    self.client.get("/api/board?category=announcement").json()[0][
                        "attachments"
                    ]
                ),
                2,
            )
            download = f"{path}/{first.json()['id']}"
            self.assertEqual(
                self.client.get(
                    f"/api/board/other/attachments/{first.json()['id']}"
                ).status_code,
                404,
            )
            first_key = next(
                key for key, value in stored.items() if len(value) == 2 * 1024 * 1024
            )
            stored[first_key] = b"corrupt"
            self.assertEqual(self.client.get(download).status_code, 503)
            stored[first_key] = b"x" * (2 * 1024 * 1024)
            self.client.post("/api/auth/logout")
            self.assertEqual(self.client.get(download).status_code, 401)
            self.signup("other@example.com")
            self.assertEqual(
                self.client.get(download).content, b"x" * (2 * 1024 * 1024)
            )
            self.assertEqual(
                self.client.post(
                    path, params={"filename": "no.txt"}, content=b"x"
                ).status_code,
                403,
            )
            self.assertEqual(self.client.delete(download).status_code, 403)
            self.client.post("/api/auth/logout")
            self.client.post(
                "/api/auth/login",
                json={"email": "learner@example.com", "password": "correct-horse-42"},
            )
            self.assertEqual(self.client.delete(download).status_code, 204)
            self.assertEqual(
                self.client.delete(f"/api/board/{post['id']}").status_code, 204
            )
            self.assertEqual(stored, {})

    def test_mission_attachment_upload_and_download_permissions(self):
        self.signup()
        user_id = self.client.get("/api/auth/me").json()["id"]
        with self.client.app.state.connect() as db:
            db.execute("UPDATE users SET role='admin' WHERE id=?", (user_id,))
        payload = {
            "mission_no": 1,
            "title": "미션",
            "description": "설명",
            "requirements": "요구사항",
            "evaluation_criteria": ["기준"],
        }
        self.assertEqual(
            self.client.post("/api/admin/missions", json=payload).status_code, 200
        )
        mission_id = self.client.get("/api/admin/missions").json()[0]["id"]
        stored = {}
        store = SimpleNamespace(
            put=lambda key, content: stored.update({key: content}),
            get=lambda key: stored[key],
            delete=lambda key: stored.pop(key, None),
        )
        with patch("backend.main.get_attachment_store", return_value=store):
            path = f"/api/admin/missions/{mission_id}/attachment"
            self.assertEqual(
                self.client.put(
                    path, params={"filename": "mission.txt"}, content=b"hello"
                ).status_code,
                200,
            )
            self.assertEqual(
                self.client.put(
                    path,
                    params={"filename": "large.txt"},
                    content=b"x" * (1024 * 1024 + 1),
                ).status_code,
                413,
            )
            self.assertEqual(
                self.client.put(
                    path, params={"filename": "../bad.txt"}, content=b"x"
                ).status_code,
                422,
            )
            self.assertEqual(len(stored), 1)
            with self.client.app.state.connect() as db:
                metadata = dict(
                    db.execute(
                        "SELECT * FROM attachments WHERE mission_id=?", (mission_id,)
                    ).fetchone()
                )
            self.assertEqual(metadata["user_id"], user_id)
            self.assertEqual(metadata["category"], "missions")
            self.assertEqual(metadata["original_filename"], "mission.txt")
            self.assertTrue(metadata["object_key"].startswith("missions/mission-01/"))
            self.assertEqual(metadata["file_size"], 5)
            self.assertEqual(metadata["content_type"], "text/plain")
            self.assertEqual(
                metadata["checksum"],
                "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
            )
            key = metadata["object_key"]
            stored[key] = b"corrupt"
            self.assertEqual(
                self.client.get(f"/api/missions/{mission_id}/attachment").status_code,
                503,
            )
            stored[key] = b"hello"
            self.assertEqual(
                self.client.get("/api/missions").json()[0]["attachment_name"],
                "mission.txt",
            )
            self.assertEqual(
                self.client.post("/api/admin/missions", json=payload).status_code, 200
            )
            self.assertEqual(
                self.client.get("/api/admin/missions").json()[0]["attachment_name"],
                "mission.txt",
            )
            self.assertEqual(
                self.client.put(
                    path, params={"filename": "자료.txt"}, content=b"x" * (1024 * 1024)
                ).status_code,
                200,
            )
            self.assertEqual(len(stored), 1)
            with self.client.app.state.connect() as db:
                db.execute(
                    "UPDATE missions SET status='draft' WHERE id=?", (mission_id,)
                )
            self.assertEqual(
                self.client.get(f"/api/missions/{mission_id}/attachment").status_code,
                200,
            )
            self.client.post("/api/auth/logout")
            self.assertEqual(
                self.client.get(f"/api/missions/{mission_id}/attachment").status_code,
                401,
            )
            self.signup("other@example.com")
            self.assertEqual(
                self.client.put(
                    path, params={"filename": "no.txt"}, content=b"x"
                ).status_code,
                403,
            )
            self.assertEqual(self.client.delete(path).status_code, 403)
            self.assertEqual(
                self.client.get(f"/api/missions/{mission_id}/attachment").status_code,
                404,
            )
            with self.client.app.state.connect() as db:
                db.execute(
                    "UPDATE missions SET status='published' WHERE id=?", (mission_id,)
                )
            downloaded = self.client.get(f"/api/missions/{mission_id}/attachment")
            self.assertEqual(downloaded.status_code, 200)
            self.assertEqual(downloaded.content, b"x" * (1024 * 1024))
            self.assertEqual(downloaded.headers["x-content-type-options"], "nosniff")
            self.assertIn(
                "%EC%9E%90%EB%A3%8C.txt", downloaded.headers["content-disposition"]
            )
            self.client.post("/api/auth/logout")
            self.client.post(
                "/api/auth/login",
                json={"email": "learner@example.com", "password": "correct-horse-42"},
            )
            self.assertEqual(self.client.delete(path).status_code, 204)
            self.assertEqual(stored, {})
            self.assertIsNone(
                self.client.get("/api/missions").json()[0]["attachment_name"]
            )

        storage_env = {
            "NEON_STORAGE_ENDPOINT": "https://example.com",
            "NEON_STORAGE_ACCESS_KEY_ID": "test-access-key-value",
            "NEON_STORAGE_SECRET_ACCESS_KEY": "test-secret-key-value",
            "NEON_STORAGE_REGION": "ap-southeast-1",
            "MISSION_ATTACHMENTS_BUCKET": "test",
        }

        # 리전·시크릿 누락: 503, 로그에는 누락된 변수 이름만 남고 값은 없음
        with (
            patch.dict(
                os.environ,
                {
                    **storage_env,
                    "NEON_STORAGE_REGION": "",
                    "NEON_STORAGE_SECRET_ACCESS_KEY": "",
                    "AWS_REGION": "us-east-1",
                    "AWS_SECRET_ACCESS_KEY": "lambda-secret-value",
                },
            ),
            patch("boto3.client") as storage_client,
            self.assertLogs("backend.main", level="ERROR") as logs,
        ):
            response = self.client.put(
                path, params={"filename": "mission.txt"}, content=b"hello"
            )
        self.assertEqual(response.status_code, 503)
        storage_client.assert_not_called()
        log_text = "\n".join(logs.output)
        self.assertIn("NEON_STORAGE_REGION", log_text)
        self.assertIn("NEON_STORAGE_SECRET_ACCESS_KEY", log_text)
        self.assertNotIn("NEON_STORAGE_ENDPOINT", log_text)
        for value in (
            "https://example.com",
            "test-access-key-value",
            "lambda-secret-value",
        ):
            self.assertNotIn(value, log_text)

        with (
            patch.dict(os.environ, storage_env),
            patch("boto3.client", side_effect=RuntimeError("storage unavailable")),
            self.assertLogs("backend.main", level="ERROR"),
        ):
            response = self.client.put(
                path, params={"filename": "mission.txt"}, content=b"hello"
            )
        self.assertEqual(response.status_code, 503)

        with (
            patch.dict(os.environ, storage_env),
            patch("boto3.client") as storage_client,
        ):
            response = self.client.put(
                path, params={"filename": "mission.txt"}, content=b"hello"
            )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            storage_client.call_args.kwargs["region_name"], "ap-southeast-1"
        )

    def test_only_admin_can_publish_or_update_missions(self):
        self.signup()
        user_id = self.client.get("/api/auth/me").json()["id"]
        payload = {
            "mission_no": 1,
            "title": "첫 미션",
            "description": "설명",
            "requirements": "요구사항",
            "evaluation_criteria": ["완료 기준"],
        }
        self.assertEqual(
            self.client.post("/api/admin/missions", json=payload).status_code, 403
        )
        self.assertEqual(
            self.client.get("/api/admin/mission-overview").status_code, 403
        )
        self.assertEqual(self.client.get("/api/admin/missions").status_code, 403)
        with self.client.app.state.connect() as db:
            db.execute("UPDATE users SET role='admin' WHERE id=?", (user_id,))
        self.assertEqual(
            self.client.post("/api/admin/missions", json=payload).status_code, 200
        )
        duplicate = {**payload, "title": "덮어쓰기 금지"}
        self.assertEqual(
            self.client.post(
                "/api/admin/missions?create_only=true", json=duplicate
            ).status_code,
            409,
        )
        with self.client.app.state.connect() as db:
            db.execute(
                "INSERT INTO missions(id,mission_no,title,description,requirements,"
                "evaluation_criteria,start_week,end_week,status,created_by,created_at,updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    "draft",
                    2,
                    "초안",
                    "설명",
                    "요구사항",
                    '["기준"]',
                    3,
                    4,
                    "draft",
                    user_id,
                    "now",
                    "now",
                ),
            )
        admin_missions = self.client.get("/api/admin/missions").json()
        self.assertEqual(
            [item["status"] for item in admin_missions], ["published", "draft"]
        )
        self.assertEqual(admin_missions[0]["title"], "첫 미션")
        self.assertEqual(admin_missions[1]["evaluation_criteria"], ["기준"])
        self.assertEqual(len(self.client.get("/api/missions").json()), 1)
        mission = self.client.get("/api/missions?week=2").json()[0]
        submission = self.client.post(
            f"/api/missions/{mission['id']}/submissions",
            json={"github_url": "https://github.com/learner/project"},
        )
        self.assertEqual(submission.status_code, 201)
        payload["title"] = "수정된 미션"
        self.assertEqual(
            self.client.post("/api/admin/missions", json=payload).status_code, 200
        )
        updated = self.client.get("/api/missions?week=1").json()[0]
        self.assertEqual(updated["id"], mission["id"])
        self.assertEqual(updated["title"], "수정된 미션")
        self.assertEqual(updated["latest_submission"]["id"], submission.json()["id"])
        completed = self.client.post(
            f"/api/missions/{mission['id']}/completion-request",
            json={"completion_criteria_confirmed": True},
        )
        self.assertEqual(completed.status_code, 200)
        overview = self.client.get("/api/admin/mission-overview")
        self.assertEqual(overview.status_code, 200)
        self.assertEqual(overview.json()["mission_count"], 1)
        member = overview.json()["users"][0]
        self.assertEqual(member["completed_missions"], 1)
        self.assertEqual(member["completion_rate"], 100)
        self.assertEqual(member["missions"][0]["status"], "completed")
        self.assertEqual(
            member["missions"][0]["submission"]["github_url"],
            "https://github.com/learner/project",
        )
        self.client.post("/api/auth/logout")
        self.signup("other@example.com")
        for repository in ("first", "second"):
            self.assertEqual(
                self.client.post(
                    f"/api/missions/{mission['id']}/submissions",
                    json={"github_url": f"https://github.com/other/{repository}"},
                ).status_code,
                201,
            )
        self.client.post("/api/auth/logout")
        self.client.post(
            "/api/auth/login",
            json={"email": "learner@example.com", "password": "correct-horse-42"},
        )
        members = {
            item["email"]: item
            for item in self.client.get("/api/admin/mission-overview").json()["users"]
        }
        self.assertEqual(members["learner@example.com"]["completed_missions"], 1)
        # Submitting mission work completes it; resubmitting keeps it completed.
        self.assertEqual(members["other@example.com"]["completed_missions"], 1)
        self.assertEqual(members["other@example.com"]["completion_rate"], 100)
        self.assertEqual(
            members["other@example.com"]["missions"][0]["submission"]["status"],
            "completed",
        )
        self.assertEqual(
            members["other@example.com"]["missions"][0]["submission"]["github_url"],
            "https://github.com/other/second",
        )
        new_mission = {**payload, "mission_no": 3, "title": "새 미션"}
        created = self.client.post(
            "/api/admin/missions?create_only=true", json=new_mission
        )
        self.assertEqual(created.status_code, 200, created.text)
        self.assertEqual(
            [item["mission_no"] for item in self.client.get("/api/missions").json()],
            [1, 3],
        )

    def test_admin_mission_overview_includes_profile_and_latest_assessment(self):
        self.signup("admin@example.com")
        admin_id = self.client.get("/api/auth/me").json()["id"]
        self.client.post("/api/auth/logout")
        self.signup()
        learner_id = self.client.get("/api/auth/me").json()["id"]
        self.assertEqual(self.profile().status_code, 201)
        with self.client.app.state.connect() as db:
            db.execute("UPDATE users SET role='admin' WHERE id=?", (admin_id,))
            for assessment_id, score, submitted_at in (
                ("old", 30, "2026-01-01T00:00:00+00:00"),
                ("new", 75, "2026-02-01T00:00:00+00:00"),
            ):
                db.execute(
                    "INSERT INTO assessments(id,user_id,status,answers,result,started_at,submitted_at) "
                    "VALUES(?,?,'submitted','{}',?,?,?)",
                    (
                        assessment_id,
                        learner_id,
                        json.dumps(
                            {
                                "total_score": score,
                                "level": "중급",
                                "skill_scores": {"Python 기초": score},
                                "strengths": ["Python 기초"],
                                "focus_areas": [],
                                "answers": [{"question_id": "q1", "answer": "secret"}],
                                "completed_at": submitted_at,
                            },
                            ensure_ascii=False,
                        ),
                        submitted_at,
                        submitted_at,
                    ),
                )
        self.client.post("/api/auth/logout")
        self.client.post(
            "/api/auth/login",
            json={"email": "admin@example.com", "password": "correct-horse-42"},
        )
        overview = self.client.get("/api/admin/mission-overview")
        self.assertEqual(overview.status_code, 200, overview.text)
        members = {item["email"]: item for item in overview.json()["users"]}
        learner = members["learner@example.com"]
        self.assertEqual(learner["self_assessed_level"], "beginner")
        self.assertEqual(learner["interest_skills"], ["Python", "FastAPI"])
        self.assertEqual(learner["weekly_hours"], 8)
        self.assertEqual(learner["duration_weeks"], 4)
        self.assertEqual(learner["assessment"]["total_score"], 75)
        self.assertEqual(learner["assessment"]["skill_scores"], {"Python 기초": 75})
        self.assertNotIn("answers", learner["assessment"])
        self.assertIsNone(members["admin@example.com"]["assessment"])
        self.assertEqual(members["admin@example.com"]["interest_skills"], [])

    def test_registration_requires_consent_and_duplicate_email_is_rejected(self):
        missing_consent = self.client.post(
            "/api/auth/signup",
            json={
                "email": "learner@example.com",
                "password": "correct-horse-42",
                "terms_agreed": True,
                "privacy_agreed": False,
            },
        )
        self.assertEqual(missing_consent.status_code, 400)
        self.assertEqual(self.signup().status_code, 201)
        self.assertEqual(self.signup().status_code, 409)

    def test_login_and_logout_manage_the_session_cookie(self):
        self.signup()
        logout = self.client.post("/api/auth/logout")
        self.assertEqual(logout.status_code, 204)
        invalid = self.client.post(
            "/api/auth/login",
            json={"email": "learner@example.com", "password": "incorrect-password"},
        )
        self.assertEqual(invalid.status_code, 401)
        login = self.client.post(
            "/api/auth/login",
            json={"email": "learner@example.com", "password": "correct-horse-42"},
        )
        self.assertEqual(login.status_code, 200)
        self.assertIn("httponly", login.headers["set-cookie"].lower())
        self.assertEqual(self.client.get("/api/auth/me").status_code, 200)
        logout = self.client.post("/api/auth/logout")
        self.assertEqual(logout.status_code, 204)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

    def test_admin_overview_is_restricted_to_admin_role(self):
        self.assertEqual(self.client.get("/api/admin/overview").status_code, 401)
        self.signup("admin@example.com")
        user = self.client.get("/api/auth/me").json()
        self.assertFalse(user["is_admin"])
        with patch.dict(os.environ, {"ADMIN_EMAILS": "admin@example.com"}):
            self.assertEqual(self.client.get("/api/admin/overview").status_code, 403)
        with self.client.app.state.connect() as db:
            db.execute("UPDATE users SET role='admin' WHERE id=?", (user["id"],))
        self.assertTrue(self.client.get("/api/auth/me").json()["is_admin"])
        overview = self.client.get("/api/admin/overview")
        self.assertEqual(overview.status_code, 200, overview.text)
        self.assertEqual(overview.json()["user_count"], 1)
        self.assertEqual(overview.json()["users"][0]["email"], "admin@example.com")
        self.assertEqual(overview.json()["users"][0]["tasks"], [])

        self.client.post("/api/auth/logout")
        self.signup("learner@example.com")
        denied = self.client.get("/api/admin/overview")
        self.assertEqual(denied.status_code, 403)

    def test_agent_chat_requires_authentication_and_ai_provider(self):
        provider_env = {
            "OPENAI_API_KEY": "",
            "OPENAI_BASE_URL": "",
            "NEON_AI_GATEWAY_TOKEN": "",
            "NEON_AI_GATEWAY_BASE_URL": "",
        }
        with patch.dict(os.environ, provider_env):
            unauthenticated = self.client.post(
                "/api/agent/chat", json={"message": "RAG를 설명해 줘"}
            )
            self.assertEqual(unauthenticated.status_code, 401)
            self.signup("agent-learner@example.com")
            unavailable = self.client.post(
                "/api/agent/chat", json={"message": "RAG를 설명해 줘"}
            )
        self.assertEqual(unavailable.status_code, 503)
        self.assertIn("AI 코치 설정", unavailable.json()["detail"])

    def test_knowledge_search_returns_relevant_citable_sources(self):
        results = search_knowledge("RAG 검색 출처 근거")
        self.assertTrue(results)
        self.assertEqual(results[0]["source_id"], "rag-fundamentals-1")
        self.assertIn("검색 결과", results[0]["content"])
        self.assertEqual(search_knowledge("xylophonezzqv"), [])

    def test_agent_uses_read_only_tool_then_returns_grounded_answer(self):
        tool_call = SimpleNamespace(
            id="call-search",
            function=SimpleNamespace(
                name="search_learning_resources",
                arguments=json.dumps({"query": "RAG source citation"}),
            ),
        )
        tool_message = SimpleNamespace(
            tool_calls=[tool_call],
            model_dump=lambda **kwargs: {
                "role": "assistant",
                "tool_calls": [
                    {
                        "id": "call-search",
                        "type": "function",
                        "function": {
                            "name": "search_learning_resources",
                            "arguments": tool_call.function.arguments,
                        },
                    }
                ],
            },
        )
        final_message = SimpleNamespace(
            tool_calls=[],
            content="RAG는 검색 결과를 근거로 답합니다. [rag-fundamentals-1]",
        )
        client = SimpleNamespace(
            chat=SimpleNamespace(
                completions=SimpleNamespace(
                    create=Mock(
                        side_effect=[
                            SimpleNamespace(
                                choices=[SimpleNamespace(message=tool_message)]
                            ),
                            SimpleNamespace(
                                choices=[SimpleNamespace(message=final_message)]
                            ),
                        ]
                    )
                )
            )
        )
        search_handler = Mock(
            return_value={"results": [{"source_id": "rag-fundamentals-1"}]}
        )

        result = run_learning_agent(
            client=client,
            model="test-model",
            message="RAG가 뭔가요?",
            history=[],
            handlers={"search_learning_resources": search_handler},
        )

        search_handler.assert_called_once_with({"query": "RAG source citation"})
        self.assertIn("[rag-fundamentals-1]", result["reply"])
        self.assertEqual(result["tool_calls"], ["search_learning_resources"])

    def test_agent_chat_returns_only_retrieved_citations(self):
        self.signup("rag-learner@example.com")
        self.assertEqual(self.client.get("/api/agent/history").json()["messages"], [])
        tool_call = SimpleNamespace(
            id="call-search",
            function=SimpleNamespace(
                name="search_learning_resources",
                arguments=json.dumps({"query": "RAG 검색 출처 근거"}),
            ),
        )
        tool_message = SimpleNamespace(
            tool_calls=[tool_call],
            model_dump=lambda **kwargs: {
                "role": "assistant",
                "tool_calls": [
                    {
                        "id": "call-search",
                        "type": "function",
                        "function": {
                            "name": "search_learning_resources",
                            "arguments": tool_call.function.arguments,
                        },
                    }
                ],
            },
        )
        final_message = SimpleNamespace(
            tool_calls=[],
            content="관련 자료를 확인했습니다. [rag-fundamentals-1] [unknown-source]",
        )
        client = SimpleNamespace(
            chat=SimpleNamespace(
                completions=SimpleNamespace(
                    create=Mock(
                        side_effect=[
                            SimpleNamespace(
                                choices=[SimpleNamespace(message=tool_message)]
                            ),
                            SimpleNamespace(
                                choices=[SimpleNamespace(message=final_message)]
                            ),
                        ]
                    )
                )
            )
        )
        with patch("backend.main.create_ai_client", return_value=client):
            response = self.client.post(
                "/api/agent/chat", json={"message": "RAG 출처 근거는?"}
            )

        self.assertEqual(response.status_code, 200, response.text)
        self.assertIn("[rag-fundamentals-1]", response.json()["reply"])
        self.assertNotIn("unknown-source", response.json()["reply"])
        self.assertEqual(
            response.json()["sources"][0]["source_id"], "rag-fundamentals-1"
        )
        history = self.client.get("/api/agent/history").json()["messages"]
        self.assertEqual(
            [message["role"] for message in history], ["user", "assistant"]
        )
        self.assertEqual(history[0]["content"], "RAG 출처 근거는?")
        self.assertEqual(history[1]["content"], response.json()["reply"])
        self.assertEqual(history[1]["sources"][0]["source_id"], "rag-fundamentals-1")

        self.assertEqual(self.client.post("/api/auth/logout").status_code, 204)
        login = self.client.post(
            "/api/auth/login",
            json={"email": "rag-learner@example.com", "password": "correct-horse-42"},
        )
        self.assertEqual(login.status_code, 200)
        restored_history = self.client.get("/api/agent/history").json()["messages"]
        self.assertEqual(
            [message["content"] for message in restored_history],
            [
                "RAG 출처 근거는?",
                response.json()["reply"],
            ],
        )

    def test_ai_client_prefers_neon_gateway_credentials(self):
        with (
            patch.dict(
                os.environ,
                {
                    "NEON_AI_GATEWAY_TOKEN": "gateway-test-token",
                    "NEON_AI_GATEWAY_BASE_URL": "https://branch-api.ai.example",
                    "OPENAI_API_KEY": "fallback-test-key",
                    "AI_MODEL": "catalog-model",
                    "OPENAI_MODEL": "fallback-model",
                },
            ),
            patch("backend.ai_client.OpenAI") as openai_client,
        ):
            create_ai_client()
            self.assertEqual(configured_model(), "catalog-model")
        openai_client.assert_called_once_with(
            api_key="gateway-test-token",
            base_url="https://branch-api.ai.example/v1",
            timeout=30.0,
            max_retries=1,
        )

    def test_grounded_plan_uses_sources_without_changing_schedule(self):
        payload = PlanGenerateInput(
            goal="RAG 학습 코치 만들기",
            duration_weeks=4,
            weekly_hours=8,
            difficulty="balanced",
            learning_style="project",
            focus_skills=["LLM·AI Agent 활용"],
            additional_requirements="검색 출처 표시",
        )
        generated_weeks = []
        for week_no in range(1, 5):
            generated_weeks.append(
                {
                    "week_no": week_no,
                    "weekly_goal": f"{week_no}주차 RAG 실습 목표",
                    "tasks": [
                        {
                            "title": f"{week_no}주차 과제 {task_no}",
                            "deliverable": "검증 가능한 구현 결과",
                            "completion_criteria": "테스트와 출처 표시를 확인",
                            "resource_ids": ["rag-fundamentals-1", "invented-source"],
                        }
                        for task_no in range(1, 3)
                    ],
                }
            )
        generated_json = json.dumps({"weeks": generated_weeks}, ensure_ascii=False)
        client = SimpleNamespace(
            chat=SimpleNamespace(
                completions=SimpleNamespace(
                    create=Mock(
                        return_value=SimpleNamespace(
                            choices=[
                                SimpleNamespace(
                                    message=SimpleNamespace(content=generated_json)
                                )
                            ]
                        ),
                    )
                )
            )
        )
        with (
            patch("backend.main.create_ai_client", return_value=client),
            patch(
                "backend.main.search_knowledge",
                return_value=[
                    {
                        "source_id": "rag-fundamentals-1",
                        "title": "RAG 학습자료: 검색 증강 생성 흐름",
                        "content": "...",
                    }
                ],
            ),
        ):
            plan = _build_grounded_plan(
                payload,
                {"self_assessed_level": "beginner", "interest_skills": ["RAG"]},
                {"skill_scores": {"LLM·AI Agent 활용": 52}},
            )

        self.assertEqual(plan["generated_by"], "retrieval_augmented_ai")
        self.assertEqual(plan["source_ids"], ["rag-fundamentals-1"])
        self.assertEqual(len(plan["weeks"]), 4)
        self.assertEqual(plan["weeks"][0]["tasks"][0]["estimated_hours"], 4)
        self.assertEqual(
            plan["weeks"][0]["tasks"][0]["learning_resources"],
            [
                "[rag-fundamentals-1] RAG 학습자료: 검색 증강 생성 흐름",
            ],
        )
        self.assertTrue(
            all(
                sum(task["estimated_hours"] for task in week["tasks"]) <= 8
                for week in plan["weeks"]
            )
        )
        self.assertEqual(_validate_plan(plan), [])

    def test_invalid_ai_plan_falls_back_to_rules(self):
        payload = PlanGenerateInput(
            goal="AI Agent 학습",
            duration_weeks=4,
            weekly_hours=6,
            difficulty="foundation",
            learning_style="examples",
            focus_skills=["LLM·AI Agent 활용"],
        )
        invalid_weeks = []
        for week_no in range(1, 5):
            invalid_weeks.append(
                {
                    "week_no": week_no,
                    "weekly_goal": f"AI 주차 {week_no}",
                    "tasks": [
                        {
                            "title": f"AI 과제 {week_no}-{task_no}",
                            "deliverable": "결과물",
                            "completion_criteria": "테스트 통과",
                            "resource_ids": [
                                (
                                    "not-in-retrieved-sources"
                                    if week_no == 4 and task_no == 2
                                    else "ai-agent-1"
                                )
                            ],
                        }
                        for task_no in range(1, 3)
                    ],
                }
            )
        invalid_json = json.dumps({"weeks": invalid_weeks}, ensure_ascii=False)
        client = SimpleNamespace(
            chat=SimpleNamespace(
                completions=SimpleNamespace(
                    create=Mock(
                        return_value=SimpleNamespace(
                            choices=[
                                SimpleNamespace(
                                    message=SimpleNamespace(content=invalid_json)
                                )
                            ]
                        ),
                    )
                )
            )
        )
        with (
            patch("backend.main.create_ai_client", return_value=client),
            patch(
                "backend.main.search_knowledge",
                return_value=[
                    {"source_id": "ai-agent-1", "title": "Agent", "content": "..."}
                ],
            ),
        ):
            plan = _build_grounded_plan(
                payload,
                {"self_assessed_level": "beginner", "interest_skills": []},
                {"skill_scores": {}},
            )

        self.assertEqual(plan["generated_by"], "규칙 기반 개인화 플래너")
        self.assertNotIn("source_ids", plan)
        self.assertNotIn("AI 과제", plan["weeks"][0]["tasks"][0]["title"])
        self.assertNotIn("AI 주차", plan["weeks"][0]["weekly_goal"])
        self.assertEqual(_validate_plan(plan), [])

    def test_password_reset_changes_password_once_and_revokes_sessions(self):
        self.signup()
        with (
            patch.dict(
                os.environ,
                {
                    "APP_BASE_URL": "http://testserver",
                    "SMTP_HOST": "smtp.example.com",
                    "SMTP_FROM": "coach@example.com",
                    "COOKIE_SECURE": "false",
                    "PASSWORD_RESET_DEV_MODE": "false",
                },
            ),
            patch("backend.main._send_password_reset_email") as send_email,
        ):
            requested = self.client.post(
                "/api/auth/password-reset-requests",
                json={"email": "learner@example.com"},
            )
        self.assertEqual(requested.status_code, 200)
        self.assertEqual(send_email.call_count, 1)
        reset_url = send_email.call_args.args[1]
        token = parse_qs(urlparse(reset_url).fragment)["reset_token"][0]

        changed = self.client.post(
            "/api/auth/password-resets",
            json={"token": token, "password": "new-secure-password"},
        )
        self.assertEqual(changed.status_code, 200)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)
        reused = self.client.post(
            "/api/auth/password-resets",
            json={"token": token, "password": "another-password"},
        )
        self.assertEqual(reused.status_code, 400)
        old_login = self.client.post(
            "/api/auth/login",
            json={"email": "learner@example.com", "password": "correct-horse-42"},
        )
        self.assertEqual(old_login.status_code, 401)
        new_login = self.client.post(
            "/api/auth/login",
            json={"email": "learner@example.com", "password": "new-secure-password"},
        )
        self.assertEqual(new_login.status_code, 200)

    def test_password_reset_request_hides_account_existence(self):
        self.signup()
        with (
            patch.dict(
                os.environ,
                {
                    "APP_BASE_URL": "http://testserver",
                    "SMTP_HOST": "smtp.example.com",
                    "SMTP_FROM": "coach@example.com",
                    "COOKIE_SECURE": "true",
                    "PASSWORD_RESET_DEV_MODE": "true",
                },
            ),
            patch("backend.main._send_password_reset_email") as send_email,
        ):
            known = self.client.post(
                "/api/auth/password-reset-requests",
                json={"email": "learner@example.com"},
            )
            unknown = self.client.post(
                "/api/auth/password-reset-requests",
                json={"email": "missing@example.com"},
            )
        self.assertEqual(known.json(), unknown.json())
        self.assertEqual(known.status_code, unknown.status_code)
        self.assertEqual(send_email.call_count, 1)

    def test_password_reset_dev_link_is_only_returned_when_enabled_for_local_http(self):
        self.signup()
        with patch.dict(
            os.environ,
            {
                "APP_BASE_URL": "",
                "COOKIE_SECURE": "false",
                "PASSWORD_RESET_DEV_MODE": "true",
            },
            clear=False,
        ):
            response = self.client.post(
                "/api/auth/password-reset-requests",
                json={"email": "learner@example.com"},
            )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            urlparse(response.json()["dev_reset_url"]).netloc, "testserver"
        )

    def test_profile_normalizes_github_url_and_translated_goal(self):
        self.signup()
        payload = {
            "nickname": "Learner",
            "learning_goal": "AI agent web development",
            "self_assessed_level": "novice",
            "interest_skills": ["Python"],
            "weekly_hours": 8,
            "duration_weeks": 8,
            "github_username": "https://github.com/octo-cat/",
            "learning_notes": "",
        }
        response = self.client.post("/api/profiles", json=payload)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["github_username"], "octo-cat")
        self.assertEqual(response.json()["learning_goal"], "AI Agent 웹서비스 개발")
        updated = self.client.patch(
            "/api/profiles/me", json={**payload, "github_username": "@octo-cat"}
        )
        self.assertEqual(updated.json()["github_username"], "octo-cat")
        invalid = self.client.patch(
            "/api/profiles/me", json={**payload, "github_username": "octo_cat"}
        )
        self.assertEqual(invalid.status_code, 422)

    def test_profile_validation_and_authentication(self):
        self.assertEqual(self.client.get("/api/profiles/me").status_code, 401)
        self.signup()
        self.assertEqual(self.client.get("/api/profiles/me").status_code, 404)
        invalid = self.client.post(
            "/api/profiles",
            json={
                "nickname": " ",
                "learning_goal": "goal",
                "self_assessed_level": "beginner",
                "interest_skills": [],
                "weekly_hours": 41,
                "duration_weeks": 4,
                "github_username": "",
                "learning_notes": "",
            },
        )
        self.assertEqual(invalid.status_code, 422)
        self.assertEqual(self.profile().status_code, 201)
        self.assertEqual(self.client.get("/api/profiles/me").json()["weekly_hours"], 8)

    def test_github_analysis_collects_public_evidence_and_saves_private_history(self):
        self.signup()

        def fake_github_get(_client, path, **kwargs):
            if path == "/repos/learner/demo":
                return {
                    "id": 12,
                    "full_name": "learner/demo",
                    "description": "A demo project",
                    "html_url": "https://github.com/learner/demo",
                    "default_branch": "main",
                    "private": False,
                    "stargazers_count": 2,
                    "updated_at": "2026-10-25T00:00:00Z",
                }
            if path.endswith("/branches/main"):
                return {"commit": {"sha": "abc123456789"}}
            if "/git/trees/" in path:
                return {
                    "truncated": False,
                    "tree": [
                        {"path": "README.md", "type": "blob", "size": 200},
                        {"path": "main.py", "type": "blob", "size": 80},
                        {"path": "tests/test_main.py", "type": "blob", "size": 40},
                    ],
                }
            if path.endswith("/readme"):
                readme = "# Demo\n\n## Features\n\n## Tech Stack\n\n## Installation and Usage\n\n## Environment Variables\n\n## API example\n\n## Tests\n\nAPI_KEY=demo-secret-value-123456"
                return {
                    "encoding": "base64",
                    "content": base64.b64encode(readme.encode()).decode(),
                }
            if path.endswith("/languages"):
                return {"Python": 500}
            if path.endswith("/commits"):
                return [
                    {
                        "sha": "abc123456789",
                        "html_url": "https://github.com/learner/demo/commit/abc123",
                        "commit": {
                            "message": "Add demo API",
                            "author": {
                                "name": "Learner",
                                "date": "2026-10-25T00:00:00Z",
                            },
                        },
                    }
                ]
            if "/contents/" in path:
                return {
                    "encoding": "base64",
                    "content": base64.b64encode(b"def app(): return True").decode(),
                }
            self.fail(f"Unexpected GitHub API path: {path} {kwargs}")

        with (
            patch("backend.main._github_get", side_effect=fake_github_get),
            patch.dict(os.environ, {"OPENAI_API_KEY": ""}),
        ):
            response = self.client.post(
                "/api/github/analyses",
                json={
                    "repo_url": "https://github.com/learner/demo",
                    "task_criteria": "Add API routes",
                },
            )
        self.assertEqual(response.status_code, 201, response.text)
        result = response.json()
        self.assertEqual(result["commit_sha"], "abc123456789")
        self.assertEqual(result["analysis_source"], "rules")
        self.assertEqual(result["tech_stack"], ["Python"])
        self.assertTrue(result["readme"]["present"])
        self.assertNotIn("demo-secret-value-123456", result["readme"]["excerpt"])
        self.assertIn("[REDACTED]", result["readme"]["excerpt"])
        self.assertEqual(
            result["analyzed_source_files"], ["main.py", "tests/test_main.py"]
        )
        self.assertEqual(result["review"]["task_verification"], "needs_review")
        self.assertEqual(
            self.client.get("/api/github/analyses").json()[0]["id"], result["id"]
        )
        self.assertEqual(
            self.client.get(f"/api/github/analyses/{result['id']}").json()[
                "commit_sha"
            ],
            result["commit_sha"],
        )

        self.client.post("/api/auth/logout")
        self.signup("other@example.com")
        self.assertEqual(
            self.client.get(f"/api/github/analyses/{result['id']}").status_code, 404
        )
        self.assertEqual(self.client.get("/api/github/analyses").json(), [])

    def test_github_analysis_rejects_non_repository_urls_before_api_access(self):
        self.signup()
        with patch("backend.main._github_get") as github_get:
            response = self.client.post(
                "/api/github/analyses",
                json={"repo_url": "https://example.com/owner/repo"},
            )
        self.assertEqual(response.status_code, 422)
        github_get.assert_not_called()

    def test_assessment_saves_resumes_scores_and_personalizes_plan(self):
        self.signup()
        self.profile()
        no_result = self.client.get("/api/assessments/latest")
        self.assertEqual(no_result.status_code, 404)
        self.assertEqual(no_result.json()["detail"], "완료된 수준 진단이 없습니다.")
        questions = self.client.get("/api/assessments/questions").json()["questions"]
        self.assertEqual(len(questions), 22)
        self.assertNotIn("answer", questions[0])
        session = self.client.post("/api/assessments/start").json()
        for question in questions:
            answer = (
                question["options"][0]["id"]
                if question["type"] == "objective"
                else "빈 목록인지 확인하고 예외 처리를 합니다."
            )
            saved = self.client.patch(
                f"/api/assessments/{session['id']}/answers",
                json={"question_id": question["id"], "answer": answer},
            )
            self.assertEqual(saved.status_code, 200)
        self.assertTrue(self.client.post("/api/assessments/start").json()["resumed"])
        with patch(
            "backend.main._grade_written_with_openai",
            return_value=(7, ["AI 루브릭 평가"]),
        ) as grader:
            result = self.client.post(f"/api/assessments/{session['id']}/submit")
        self.assertEqual(grader.call_count, 2)
        self.assertEqual(result.status_code, 200)
        self.assertGreater(result.json()["total_score"], 0)
        self.assertEqual(result.json()["skill_scores"]["코드 이해·오류 분석"], 70)
        self.assertEqual(
            self.client.post(f"/api/assessments/{session['id']}/submit").json()[
                "total_score"
            ],
            result.json()["total_score"],
        )
        latest = self.client.get("/api/assessments/latest")
        self.assertEqual(latest.status_code, 200)
        self.assertEqual(latest.json()["id"], session["id"])

        plan = self.client.post(
            "/api/plans/generate",
            json={
                "goal": "FastAPI 기반 AI 학습 서비스",
                "duration_weeks": 4,
                "weekly_hours": 8,
                "difficulty": "balanced",
                "learning_style": "project",
                "focus_skills": ["API·데이터 처리"],
                "additional_requirements": "",
            },
        )
        self.assertEqual(plan.status_code, 201, plan.text)
        plan_data = plan.json()
        self.assertEqual(len(plan_data["weeks"]), 4)
        self.assertTrue(
            all(
                sum(task["estimated_hours"] for task in week["tasks"]) <= 8
                for week in plan_data["weeks"]
            )
        )
        self.assertTrue(
            self.client.post(f"/api/plans/{plan_data['id']}/validate").json()["valid"]
        )
        self.assertEqual(
            self.client.get("/api/plans/current").json()["status"], "draft"
        )
        approved = self.client.post(f"/api/plans/{plan_data['id']}/approve")
        self.assertEqual(approved.status_code, 200)
        self.assertEqual(
            self.client.get("/api/plans/current").json()["status"], "approved"
        )

        progress = self.client.get("/api/progress/dashboard")
        self.assertEqual(progress.status_code, 200, progress.text)
        self.assertEqual(progress.json()["total_tasks"], 8)
        self.assertEqual(progress.json()["completion_rate"], 0)
        task_id = "w1-t1"
        started = self.client.patch(
            f"/api/tasks/{task_id}",
            json={
                "status": "in_progress",
                "learning_notes": "API 요청을 구현했습니다.",
            },
        )
        self.assertEqual(started.status_code, 200, started.text)
        self.assertEqual(started.json()["status"], "in_progress")
        self.assertTrue(started.json()["learning_start_date"])
        time_log = self.client.post(
            f"/api/tasks/{task_id}/time-logs",
            json={
                "learning_date": "2026-10-24",
                "duration_minutes": 60,
                "notes": "요청 처리 실습",
            },
        )
        self.assertEqual(time_log.status_code, 201, time_log.text)
        time_edit = self.client.patch(
            f"/api/tasks/{task_id}/time-logs/{time_log.json()['id']}",
            json={
                "learning_date": "2026-10-24",
                "duration_minutes": 75,
                "notes": "오류 처리까지 실습",
            },
        )
        self.assertEqual(time_edit.status_code, 200, time_edit.text)
        self.assertEqual(time_edit.json()["duration_minutes"], 75)
        submission = self.client.post(
            f"/api/tasks/{task_id}/submissions",
            json={
                "github_url": "https://github.com/learner/project",
                "explanation": "기능 구현 결과",
            },
        )
        self.assertEqual(submission.status_code, 201, submission.text)
        self.assertEqual(
            self.client.post(
                f"/api/tasks/{task_id}/completion-request",
                json={"completion_criteria_confirmed": False},
            ).status_code,
            422,
        )
        completed = self.client.post(
            f"/api/tasks/{task_id}/completion-request",
            json={"completion_criteria_confirmed": True},
        )
        self.assertEqual(completed.status_code, 200, completed.text)
        self.assertEqual(completed.json()["status"], "completed")
        dashboard = self.client.get("/api/progress/dashboard").json()
        self.assertEqual(dashboard["completed_tasks"], 1)
        self.assertEqual(dashboard["actual_minutes"], 75)
        self.assertEqual(dashboard["weeks"][0]["completed_tasks"], 1)
        user_id = self.client.get("/api/auth/me").json()["id"]
        with self.client.app.state.connect() as db:
            db.execute("UPDATE users SET role='admin' WHERE id=?", (user_id,))
        overview = self.client.get("/api/admin/overview")
        self.assertEqual(overview.status_code, 200, overview.text)
        admin_user = overview.json()["users"][0]
        self.assertEqual(admin_user["total_tasks"], 8)
        self.assertEqual(admin_user["completed_tasks"], 1)
        self.assertEqual(admin_user["actual_minutes"], 75)
        self.assertEqual(
            admin_user["tasks"][0]["submission_url"],
            "https://github.com/learner/project",
        )
        self.assertEqual(
            len(self.client.get(f"/api/tasks/{task_id}/time-logs").json()), 1
        )
        statistics = self.client.get("/api/progress/statistics")
        self.assertEqual(statistics.status_code, 200, statistics.text)
        self.assertEqual(statistics.json()["completion_rate"], 12)
        activities = self.client.get("/api/progress/activities")
        self.assertEqual(activities.status_code, 200, activities.text)
        self.assertEqual(activities.json()[0]["event_type"], "task_completed")
        self.assertIn(
            "time_log_updated",
            [activity["event_type"] for activity in activities.json()],
        )
        coaching = self.client.post("/api/coach/progress-feedback")
        self.assertEqual(coaching.status_code, 200, coaching.text)
        self.assertEqual(coaching.json()["source"], "record_based_rules")
        revision = self.client.post(
            f"/api/plans/{plan_data['id']}/revision-request",
            json={"reason": "주당 학습 가능 시간이 변경되었습니다."},
        )
        self.assertEqual(revision.status_code, 201, revision.text)

    def test_plan_approval_blocks_over_budget_and_other_user_cannot_read(self):
        self.signup()
        self.profile()
        questions = self.client.get("/api/assessments/questions").json()["questions"]
        session = self.client.post("/api/assessments/start").json()
        for question in questions:
            if question["type"] == "objective":
                self.client.patch(
                    f"/api/assessments/{session['id']}/answers",
                    json={
                        "question_id": question["id"],
                        "answer": question["options"][0]["id"],
                    },
                )
        self.client.post(f"/api/assessments/{session['id']}/submit")
        plan = self.client.post(
            "/api/plans/generate",
            json={
                "goal": "서비스 개발",
                "duration_weeks": 4,
                "weekly_hours": 2,
                "difficulty": "foundation",
                "learning_style": "examples",
                "focus_skills": [],
                "additional_requirements": "",
            },
        ).json()
        plan["weeks"][0]["tasks"][0]["estimated_hours"] = 3
        invalid = self.client.patch(f"/api/plans/{plan['id']}", json={"plan": plan})
        self.assertEqual(invalid.status_code, 422)
        self.client.post("/api/auth/logout")
        self.signup("other@example.com")
        self.assertEqual(self.client.get(f"/api/plans/{plan['id']}").status_code, 404)

    def test_question_bank_shape(self):
        self.assertEqual(len(QUESTIONS), 22)
        objective = [q for q in QUESTIONS if q["type"] == "objective"]
        self.assertEqual(len(objective), 20)
        self.assertEqual(len({q["category"] for q in QUESTIONS}), 5)

    def test_written_grader_uses_openai_structured_rubric(self):
        content = json.dumps(
            {
                "root_cause_score": 4,
                "root_cause_evidence": "빈 목록에서 첫 항목을 요청하면 인덱스 오류가 발생합니다.",
                "solution_score": 3,
                "solution_evidence": "빈 목록 여부를 먼저 확인하라고 제안했습니다.",
                "clarity_score": 1,
                "clarity_evidence": "설명은 간결하지만 예외 처리 설명은 없습니다.",
                "feedback": "입력 검증을 추가하고 예외 처리 결과도 명시해 보세요.",
            }
        )
        requests = []

        def handle_request(request):
            requests.append(json.loads(request.content))
            return httpx.Response(
                200,
                json={
                    "id": "chatcmpl-test",
                    "object": "chat.completion",
                    "created": 1,
                    "model": "gpt-4o-mini",
                    "choices": [
                        {
                            "index": 0,
                            "message": {"role": "assistant", "content": content},
                            "finish_reason": "stop",
                        }
                    ],
                },
            )

        with httpx.Client(transport=httpx.MockTransport(handle_request)) as http_client:
            client = OpenAI(api_key="test-key", http_client=http_client)
            with (
                patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}),
                patch("backend.ai_client.OpenAI", return_value=client),
            ):
                score, feedback = _grade_written_with_openai(
                    QUESTIONS[21], "빈 목록인지 확인하고 예외를 처리합니다."
                )
        self.assertEqual(score, 8)
        self.assertEqual(len(feedback), 4)
        self.assertEqual(requests[0]["model"], "gpt-4o-mini")
        self.assertEqual(requests[0]["response_format"]["json_schema"]["strict"], True)
        self.assertIn(
            "빈 목록인지 확인하고 예외를 처리합니다.",
            requests[0]["messages"][1]["content"],
        )

    def test_missing_openai_key_preserves_answers_and_allows_retry(self):
        self.signup()
        self.profile()
        session = self.client.post("/api/assessments/start").json()
        saved = self.client.patch(
            f"/api/assessments/{session['id']}/answers",
            json={
                "question_id": "q21",
                "answer": "네트워크 오류와 응답 상태를 확인합니다.",
            },
        )
        self.assertEqual(saved.status_code, 200)
        with patch.dict(os.environ, {"OPENAI_API_KEY": ""}):
            failed = self.client.post(f"/api/assessments/{session['id']}/submit")
        self.assertEqual(failed.status_code, 503)
        self.assertIn("OPENAI_API_KEY", failed.json()["detail"])
        resumed = self.client.get(f"/api/assessments/{session['id']}")
        self.assertEqual(resumed.json()["status"], "in_progress")
        self.assertEqual(
            resumed.json()["answers"]["q21"], "네트워크 오류와 응답 상태를 확인합니다."
        )


if __name__ == "__main__":
    unittest.main()
