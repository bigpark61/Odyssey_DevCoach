"""Optional Chromium mission flow test; install playwright and Chromium to run."""

import os
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = r"""
window.fixture = {
  calls: [],
  user: {id:'learner', email:'learner@example.com', is_admin:false, profile_completed:true, assessment_completed:true},
    profile: {nickname:'학습자', learning_goal:'AI Agent 웹서비스 개발', self_assessed_level:'beginner', interest_skills:['Python'], weekly_hours:8, duration_weeks:8, github_username:'', learning_notes:''},
  assessment: {level:'초급', total_score:75, feedback:'진단 결과', skill_scores:{'Python 기초':80}, focus_areas:[], strengths:[]},
  noAssessment: false, noMissions: false, failMissions: false, pendingGithub: null,
    mission: {id:'m1', mission_no:1, title:'첫 미션', description:'설명', requirements:'요구사항', evaluation_criteria:['기준'], start_week:1, end_week:2, status:'published', latest_submission:null}
};
window.fixture.adminMissions = [window.fixture.mission];
window.fixture.posts = [];
window.fetch = async (url, options = {}) => {
    const path = String(url).split('?')[0]; const f = window.fixture;
  f.calls.push(path);
  const respond = (data, status=200) => new Response(JSON.stringify(data), {status, headers:{'Content-Type':'application/json'}});
    if (path === '/api/board' && options.method === 'POST') {
        const body = JSON.parse(options.body); const post = {...body, id:'p1', author_id:'admin', author_name:'Admin', created_at:new Date().toISOString(), attachments:[]};
        post.updated_at = post.created_at; f.posts.push(post); return respond(post, 201);
    }
    if (path === '/api/board/p1' && options.method === 'PATCH') {Object.assign(f.posts[0], JSON.parse(options.body)); return respond(f.posts[0]);}
    if (path === '/api/board/p1/attachments' && options.method === 'POST') {
        const post = f.posts[0]; const filename = new URL(String(url), 'http://odyssey.test').searchParams.get('filename');
        const attachment = {id:'a'+(++f.nextAttachment), filename, size:options.body.size}; post.attachments.push(attachment); return respond(attachment, 201);
    }
    if (path.startsWith('/api/board/p1/attachments/') && options.method === 'DELETE') {
        f.posts[0].attachments = f.posts[0].attachments.filter(item => item.id !== path.split('/').pop());
        return new Response(null, {status:204});
    }
    if (path === '/api/board') return respond(f.posts);
  if (path === '/api/auth/me') return respond(f.user);
    if (path === '/api/profiles/me' && options.method === 'PATCH') {f.profile = JSON.parse(options.body); return respond(f.profile);}
    if (path === '/api/profiles/me') return respond(f.profile);
    if (path === '/api/profiles' && options.method === 'POST') {f.user.profile_completed=true; f.profile=JSON.parse(options.body); return respond(f.profile,201);}
  if (path === '/api/assessments/latest') return f.noAssessment ? respond({detail:'없음'},404) : respond(f.assessment);
    if (path === '/api/missions') return f.failMissions ? respond({detail:'오류'},500) : respond(f.noMissions ? [] : f.adminMissions.filter(item => item.status === 'published'));
    if (path === '/api/admin/mission-overview') return respond({user_count:1, mission_count:f.adminMissions.filter(item => item.status === 'published').length, users:[]});
    if (path === '/api/admin/missions' && options.method === 'POST') {
        const body = JSON.parse(options.body); const existing = f.adminMissions.find(item => item.mission_no === body.mission_no);
        if (existing && String(url).includes('create_only=true')) return respond({detail:'중복'},409);
        if (existing) Object.assign(existing, body, {status:'published'});
        else f.adminMissions.push({...body, id:'m'+body.mission_no, start_week:body.mission_no*2-1, end_week:body.mission_no*2, status:'published', latest_submission:null});
        return respond({id:'m'+body.mission_no, status:'published'});
    }
    if (path === '/api/admin/missions/m2/attachment' && options.method === 'PUT') {
        f.adminMissions.find(item => item.id === 'm2').attachment_name = new URL(String(url), 'http://odyssey.test').searchParams.get('filename');
        f.attachmentSize = options.body.size;
        return respond({});
    }
    if (path === '/api/admin/missions') return respond(f.adminMissions);
  if (path === '/api/agent/history') return respond({messages:[]});
  if (path === '/api/github/analyses' && options.method === 'POST') return new Promise(resolve => {f.pendingGithub = () => resolve(respond({id:'old-result'}));});
  if (path === '/api/github/analyses') return respond([]);
  if (path === '/api/missions/m1/submissions') {
    f.mission.latest_submission = {...JSON.parse(options.body), attempt_no:1, status:'submitted'};
    return respond({}, 201);
  }
  if (path === '/api/missions/m1/completion-request') {
    f.mission.latest_submission.status = 'completed';
    return respond({status:'completed'});
  }
    if (path === '/api/missions/m2/submissions') {
        f.adminMissions[1].latest_submission = {...JSON.parse(options.body), attempt_no:1, status:'submitted'};
        return respond({}, 201);
    }
    if (path === '/api/missions/m2/completion-request') {
        f.adminMissions[1].latest_submission.status = 'completed';
        return respond({status:'completed'});
    }
  return respond({detail:'Unexpected request: '+path}, 404);
};
"""


def run():
    html = re.sub(
        r'<script[^>]*src="[^"]*"[^>]*></script>',
        "",
        (ROOT / "frontend/index.html").read_text(encoding="utf-8"),
    )
    html = re.sub(r"<link[^>]*>", "", html)
    with sync_playwright() as playwright:
        options = {"headless": True, "args": ["--no-sandbox"]}
        if os.getenv("PLAYWRIGHT_CHROMIUM_EXECUTABLE"):
            options["executable_path"] = os.environ["PLAYWRIGHT_CHROMIUM_EXECUTABLE"]
        browser = playwright.chromium.launch(**options)
        page = browser.new_page(viewport={"width": 390, "height": 844})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route(
            "http://odyssey.test/",
            lambda route: route.fulfill(body=html, content_type="text/html"),
        )
        page.goto("http://odyssey.test/")
        page.add_script_tag(content=FIXTURE)
        page.add_script_tag(
            content=(ROOT / "frontend/app.js").read_text(encoding="utf-8")
        )
        page.add_script_tag(
            content=(ROOT / "frontend/i18n.js").read_text(encoding="utf-8")
        )
        stylesheet = page.add_style_tag(
            content=(ROOT / "frontend/styles.css").read_text(encoding="utf-8")
        )

        def check_header(role):
            for width in (320, 390, 620, 829, 1100, 1440):
                page.set_viewport_size({"width": width, "height": 844})
                for language in ("ko", "en"):
                    page.evaluate(
                        "language => window.odysseyI18n.setLanguage(language)", language
                    )
                    assert page.evaluate("""() => {
                        const header = document.querySelector('.topbar').getBoundingClientRect();
                        return [...document.querySelectorAll('.topbar button, .brand')].every(element => {
                            const rect = element.getBoundingClientRect();
                            const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
                            return rect.top >= header.top && rect.bottom <= header.bottom &&
                                rect.left >= 0 && rect.right <= innerWidth && element.contains(hit);
                        });
                    }"""), f"{role} header is clipped at {width}px ({language})"

        page.evaluate(
            "async () => { state.user = fixture.user; await openMissionView(); }"
        )
        check_header("Learner")
        page.locator('[data-progress-view="dashboard"]').click()
        expect(page.locator(".learner-dashboard")).to_be_visible()
        page.evaluate("""async () => {
            state.user = {...fixture.user, is_admin:true};
            await openAdminView();
        }""")
        check_header("Admin")
        page.locator("#learner-view").click()
        expect(page.locator(".learner-dashboard")).to_be_visible()
        stylesheet.evaluate("element => element.remove()")
        page.set_viewport_size({"width": 390, "height": 844})
        page.evaluate("""() => {
            state.questions = Array.from({length:22}, (_, index) => ({
                id:String(index), category:'LLM·AI Agent 활용', type:'objective',
                prompt:'LLM 프롬프트에서 역할과 출력 형식을 명확하게 지정하는 이유는 무엇인가요?',
                code:'요구사항과 응답 형식을 구체적으로 전달',
                options:[{id:'0', text:'모델의 응답 방향과 일관성을 높이기 위해'}]
            }));
            state.answers = Object.fromEntries(Array.from({length:15}, (_, index) => [String(index), '0']));
            renderQuestion(15);
            window.odysseyI18n.setLanguage('en');
        }""")
        expect(page.locator(".step-meta").first).to_contain_text("16 / 22 questions")
        expect(page.locator(".question-card .eyebrow")).to_have_text(
            "Q16 · Multiple choice"
        )
        expect(page.locator(".code-block")).to_have_text(
            "Specify the requirements and response format clearly"
        )
        assert page.evaluate("""() => [
            'score = 85\\n# 80 이상일 때 출력',
            'def add(a, b):\\n    # 결과 반환',
            '입문 단계'
        ].every(text => !/[가-힣]/.test(window.odysseyI18n.translate(text)))""")
        page.evaluate("""() => {
            state.user = fixture.user;
            state.assessmentResult = {
                level:'초급', total_score:60,
                feedback:'종합 60점으로 초급 단계입니다. 코드 이해·오류 분석 영역을 우선 보완하고, Python 기초 강점은 실습 프로젝트에 활용해 보세요.',
                grading_method:'객관식 정답 비교 및 OpenAI 루브릭 기반 서술형 의미 평가',
                skill_scores:{'Python 기초':80}, focus_areas:['코드 이해·오류 분석'], strengths:['Python 기초']
            };
            renderResults();
        }""")
        expect(page.locator(".result-score h2")).to_have_text("Beginner level")
        expect(page.locator(".result-score p")).to_contain_text(
            "Prioritize improving Code comprehension and debugging"
        )
        expect(page.locator(".notice").first).to_contain_text("Multiple-choice")
        expect(page.locator(".notice").last).to_contain_text(
            "Strengths: Python fundamentals"
        )
        page.evaluate("() => window.odysseyI18n.setLanguage('ko')")
        expect(page.locator(".result-score h2")).to_have_text("초급 단계")
        page.evaluate("""() => {
              state.user = fixture.user;
              state.plan = null;
              state.assessmentResult = {level:'초급', total_score:75, feedback:'진단 결과', skill_scores:{}, focus_areas:[], strengths:[]};
              renderResults();
            }""")
        page.locator("#result-next").click()
        expect(page.get_by_role("heading", name="나의 미션")).to_be_visible()
        expect(page.get_by_role("heading", name="미션 목록")).to_be_visible()
        expect(page.locator("#mission-m1")).to_have_count(0)
        expect(page.locator('[data-select-mission="m1"]')).to_contain_text("선택하기")
        page.locator('[data-select-mission="m1"]').click()
        expect(page.locator("#mission-m1")).to_be_visible()
        expect(page.locator('[data-select-mission="m1"]')).to_have_attribute(
            "aria-pressed", "true"
        )
        page.locator(".mission-submission-form input[name=github_url]").fill(
            "https://github.com/learner/mission"
        )
        page.locator(".mission-submission-form button").click()
        page.locator(".mission-completion-form input").check()
        page.locator(".mission-completion-form button").click()
        expect(page.locator(".task-state.state-completed")).to_be_visible()
        page.evaluate(
            "async () => { state.plan = {status:'approved'}; await continueUser(); }"
        )
        expect(page.get_by_role("heading", name="학습자님의 학습 현황")).to_be_visible()
        expect(page.get_by_text("75점", exact=True)).to_be_visible()
        expect(page.get_by_text("80점", exact=True)).to_be_visible()
        expect(page.locator(".dashboard-mission-row")).to_contain_text("완료")
        page.locator(".dashboard-mission-row").click()
        expect(page.locator("#mission-m1")).to_be_visible()
        page.locator(".brand").click()
        expect(page.get_by_role("heading", name="학습자님의 학습 현황")).to_be_visible()
        assert page.evaluate("state.user.id === 'learner'")
        assert "/api/auth/logout" not in page.evaluate("fixture.calls")
        page.locator("#dashboard-results").click()
        expect(
            page.get_by_role("heading", name="나의 다음 성장을 확인해요")
        ).to_be_visible()
        page.locator("#result-dashboard").click()
        expect(page.locator("#dashboard-agent")).to_be_visible()
        page.locator("#dashboard-agent").click()
        expect(page.locator("#agent-chat-form")).to_be_visible()
        page.locator(".brand").click()
        expect(page.locator("#dashboard-github")).to_be_visible()
        page.locator("#dashboard-github").click()
        expect(page.locator("#github-analysis-form")).to_be_visible()
        page.locator("#github-repo-url").fill("https://github.com/learner/project")
        page.locator("#github-analysis-form button[type=submit]").click()
        page.wait_for_function("!!fixture.pendingGithub")
        page.evaluate(
            "async () => { resetAgentSession(); state.user = {...fixture.user, id:'other'}; await openLearnerDashboard(); }"
        )
        page.evaluate("fixture.pendingGithub()")
        expect(page.get_by_role("heading", name="학습자님의 학습 현황")).to_be_visible()
        assert page.evaluate("state.githubResult === null")
        page.locator('[data-progress-view="dashboard"]').click()
        expect(page.locator(".dashboard-mission-row")).to_be_visible()
        assert page.evaluate("fixture.mission.latest_submission.status") == "completed"
        assert not page.evaluate(
            "fixture.calls.some(path => path.includes('/plans') || path.includes('/progress'))"
        )
        page.evaluate(
            "() => { fixture.noAssessment = true; fixture.noMissions = true; }"
        )
        page.locator('[data-progress-view="dashboard"]').click()
        expect(page.get_by_text("사전진단 결과가 없습니다.")).to_be_visible()
        expect(page.get_by_text("아직 공개된 미션이 없습니다.")).to_be_visible()
        page.evaluate(
            "() => { fixture.noAssessment = false; fixture.failMissions = true; }"
        )
        page.locator('[data-progress-view="dashboard"]').click()
        expect(page.get_by_text("미션 현황을 불러오지 못했습니다.")).to_be_visible()
        expect(page.get_by_text("75점", exact=True)).to_be_visible()
        page.evaluate("""async () => {
            fixture.failMissions = false;
            fixture.noMissions = false;
            fixture.user = {id:'admin', email:'admin@example.com', is_admin:true, profile_completed:false, assessment_completed:false};
            state.user = fixture.user;
            await openAdminView();
        }""")
        expect(page.get_by_role("heading", name="미션 목록")).to_be_visible()
        page.locator(".brand").click()
        expect(page.get_by_role("heading", name="관리자 대시보드")).to_be_visible()
        assert page.evaluate("state.user.id === 'admin'")
        page.evaluate("() => { fixture.nextAttachment = 0; }")
        page.locator("#admin-announcements").click()
        page.locator("#new-board-post").click()
        page.locator("#board-title").fill("공지 테스트")
        page.locator("#board-content").fill("내용")
        page.locator("#board-attachments").set_input_files(
            [
                {"name": "one.txt", "mimeType": "text/plain", "buffer": b"1"},
                {"name": "two.txt", "mimeType": "text/plain", "buffer": b"2"},
                {"name": "three.txt", "mimeType": "text/plain", "buffer": b"3"},
            ]
        )
        page.locator("#board-form button[type=submit]").click()
        expect(page.locator("#toast")).to_have_text(
            "공지사항 첨부파일은 최대 2개입니다."
        )
        page.locator("#board-attachments").set_input_files(
            {
                "name": "large.txt",
                "mimeType": "text/plain",
                "buffer": b"x" * (2 * 1024 * 1024 + 1),
            }
        )
        page.locator("#board-form button[type=submit]").click()
        expect(page.locator("#toast")).to_have_text(
            "첨부파일은 각각 2MB 이하여야 합니다."
        )
        page.locator("#board-attachments").set_input_files(
            [
                {"name": "one.txt", "mimeType": "text/plain", "buffer": b"first"},
                {"name": "two.txt", "mimeType": "text/plain", "buffer": b"second"},
            ]
        )
        page.locator("#board-form button[type=submit]").click()
        expect(page.locator(".board-attachments a")).to_have_count(2)
        expect(page.locator(".board-attachments")).to_contain_text("첨부파일")
        expect(page.locator(".board-attachments a").first).to_have_attribute(
            "href", "/api/board/p1/attachments/a1"
        )
        expect(page.locator(".board-attachments a").first).to_have_attribute(
            "download", ""
        )
        page.locator('[data-edit-board="p1"]').click()
        expect(page.locator(".board-edit-attachments a")).to_have_count(2)
        expect(page.locator(".board-edit-attachments a").first).to_have_attribute(
            "href", "/api/board/p1/attachments/a1"
        )
        page.locator('input[name="remove_attachment"]').first.check()
        page.locator("#board-attachments").set_input_files(
            {"name": "new.txt", "mimeType": "text/plain", "buffer": b"replacement"}
        )
        page.locator("#board-form button[type=submit]").click()
        expect(page.locator(".board-attachments a")).to_have_count(2)
        expect(page.locator(".board-attachments")).to_contain_text("new.txt")
        page.locator("#admin-nav").click()
        expect(page.get_by_role("heading", name="관리자 대시보드")).to_be_visible()
        expect(page.locator(".admin-mission-row")).to_have_count(1)
        expect(page.locator("#admin-mission-editor summary")).to_have_text("미션 등록")
        page.locator("#admin-add-mission").click()
        expect(page.locator("#mission-number")).to_have_value("2")
        page.locator("#mission-title").fill("두 번째 미션")
        page.locator("#mission-description").fill("미션 설명")
        page.locator("#mission-requirements").fill("요구사항")
        page.locator("#mission-criteria").fill("완료 기준")
        page.locator("#mission-attachment").set_input_files(
            {"name": "guide.txt", "mimeType": "text/plain", "buffer": b"mission guide"}
        )
        page.locator("#admin-mission-form button[type=submit]").click()
        expect(page.locator(".admin-mission-row")).to_have_count(2)
        assert page.evaluate("fixture.attachmentSize") == len(b"mission guide")
        page.locator('[data-edit-mission="2"]').click()
        expect(page.locator("#mission-title")).to_have_value("두 번째 미션")
        expect(page.locator("#mission-attachment-current a")).to_have_text(
            "guide.txt 다운로드"
        )
        expect(page.locator("#mission-attachment-current a")).to_have_attribute(
            "href", "/api/missions/m2/attachment"
        )
        expect(page.locator("#mission-attachment-current a")).to_have_attribute(
            "download", ""
        )
        page.locator("#mission-title").fill("수정된 미션")
        page.locator("#admin-mission-form button[type=submit]").click()
        expect(page.locator(".admin-mission-row").nth(1)).to_contain_text("수정된 미션")
        page.evaluate("""() => fixture.adminMissions.push({
            id:'m3', mission_no:3, title:'비공개 초안', description:'설명', requirements:'요구사항',
            evaluation_criteria:['기준'], start_week:5, end_week:6, status:'draft'
        })""")
        page.locator("#admin-refresh").click()
        expect(page.locator(".admin-mission-row").nth(2)).to_contain_text("초안")
        page.locator("#learner-view").click()
        expect(page.locator("#profile-form")).to_be_visible()
        page.locator(".brand").click()
        expect(page.locator("#profile-form")).to_be_visible()
        page.locator("#nickname").fill("관리자 학습자")
        page.locator("#profile-form button[type=submit]").click()
        expect(page.get_by_role("heading", name="AI 개발 역량 진단")).to_be_visible()
        page.locator("#admin-nav").click()
        expect(page.get_by_role("heading", name="관리자 대시보드")).to_be_visible()
        page.locator("#learner-view").click()
        expect(
            page.get_by_role("heading", name="관리자 학습자님의 학습 현황")
        ).to_be_visible()
        expect(page.get_by_text("비공개 초안")).to_have_count(0)
        page.locator("#learner-profile").click()
        page.locator("#nickname").fill("관리자 학습자")
        page.locator("#profile-form button[type=submit]").click()
        expect(
            page.get_by_role("heading", name="관리자 학습자님의 학습 현황")
        ).to_be_visible()
        page.locator('[data-open-mission="m2"]').click()
        expect(page.locator("#mission-m2 .mission-attachment a")).to_have_attribute(
            "href", "/api/missions/m2/attachment"
        )
        expect(page.locator("#mission-m2 .mission-attachment a")).to_have_text(
            "guide.txt 다운로드"
        )
        page.locator("#mission-m2 input[name=github_url]").fill(
            "https://github.com/admin/mission"
        )
        page.locator("#mission-m2 .mission-submission-form button").click()
        page.locator("#mission-m2 .mission-completion-form input").check()
        page.locator("#mission-m2 .mission-completion-form button").click()
        expect(page.locator("#mission-m2 .state-completed")).to_be_visible()
        page.locator("#admin-nav").click()
        expect(page.get_by_role("heading", name="관리자 대시보드")).to_be_visible()
        assert not errors, errors
        browser.close()
    print("PASS: assessment, mission completion and login without a learning plan")


if __name__ == "__main__":
    run()
