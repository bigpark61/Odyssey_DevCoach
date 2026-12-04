# Odyssey DevCoach

> **AI 기반 자기주도 학습 및 프로젝트 코칭 플랫폼**  
> AI-native Final Project · 최종 제출용 README · 2026-12-04 정리

## 목차

1. [프로젝트 소개](#1-프로젝트-소개)
2. [팀원 및 역할](#2-팀원-및-역할)
3. [주요 기능 및 구현 범위](#3-주요-기능-및-구현-범위)
4. [기술 스택](#4-기술-스택)
5. [시스템 아키텍처](#5-시스템-아키텍처)
6. [핵심 AI 기술](#6-핵심-ai-기술)
7. [설치 및 실행](#7-설치-및-실행)
8. [테스트 및 검증 결과](#8-테스트-및-검증-결과)
9. [실사용자 테스트 및 피드백](#9-실사용자-테스트-및-피드백)
10. [배포 및 관련 링크](#10-배포-및-관련-링크)
11. [보안·개인정보 및 AI 사용 고지](#11-보안개인정보-및-ai-사용-고지)
12. [제출 전 점검표](#12-제출-전-점검표)

## 1. 프로젝트 소개

### 1.1 개요

Odyssey DevCoach는 개발 학습자가 **프로필 등록 → 역량 진단 → 관리자 공개 미션 수행 → GitHub 결과 등록 및 완료** 과정을 경험할 수 있도록 지원하는 웹 기반 학습 서비스입니다.

### 1.2 해결하려는 문제

- 학습자가 자신의 개발 역량과 부족한 영역을 객관적으로 파악하기 어려움
- 학습 목표와 가용 시간에 맞는 실행 가능한 계획 수립이 어려움
- 개발 도중 오류·개념 질문에 대해 즉각적인 도움을 얻기 어려움
- 학습·과제 진행 상황을 지속적으로 관리하기 어려움

### 1.3 대상 사용자 및 목표

- **대상:** Python·API·Git·AI 기초를 학습하는 개발 입문자 및 자기주도 학습자
- **목표:** 역량 진단과 관리자가 제시한 미션의 수행·결과 관리를 하나의 서비스에서 제공
- **활용 확장:** 해외 IT 교육생의 GitHub 기반 과제관리 및 멘토링 플랫폼으로 확장 가능 
### 1.4 차별성

1. 객관식 20문항과 서술형 2문항을 결합한 역량 진단
2. AI 생성 결과를 검증하고 실패 시 규칙 기반 계획으로 대체하는 안전한 설계
3. 출처가 표시되는 로컬 RAG 기반 학습 코칭
4. 사용자 본인의 학습 진도와 과제만 조회하도록 제한된 읽기 전용 Agent 도구

## 2. 팀원 및 역할

> 아래는 **3인 팀의 권장 역할 구분**입니다. 실제 담당자 이름과 GitHub 계정, 기여 근거는 최종 제출 전에 확인하여 기입하세요.

| 팀원   | 이름 / GitHub | 담당 역할(기입·수정)                   | 주요 산출물·기여 근거                                                                                                                                                                                       |
| ---- | ----------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 팀원 1 | **[박경부]**   | 프로젝트 총괄, Backend/API, 인증·DB·배포 | Odyssey DevCoach의 프로젝트 구축과 통합 관리를 담당하고, 사용자 대시보드와 주요 화면 이동 체계를 구현하였다. AI Agent, RAG 기반 학습자료 검색, 학습계획 보강 기능을 개발하고, 학습통계 및 수준진단 기능의 오류 개선을 수행하였다. 또한 GitHub 브랜치와 Pull Request 기반의 협업 및 기능 통합을 담당하였다.      |
| 팀원 2 | **[류정민]**   | AI Agent, RAG, 서술형 평가, AI 학습계획, 인트로 디자인 | Vercel 배포 설정과 Python 실행환경 구성을 담당하고, 이메일 기반 비밀번호 재설정 기능을 구현하였다. 완료 과제의 진도 저장 오류를 수정하고 배포 및 설치 안내를 README에 반영하여 시스템 운영 안정성과 재현성을 개선하였다. 사용자 피드백을 정리·반영하였으며, Odyssey DevCoach의 인트로 디자인을 담당하였다. |
| 팀원 3 | **[최석준]**   | Frontend, 화면 연계, 테스트·문서화       | GitHub 프로젝트 분석 기능과 분석 이력 관리 기능을 개발·통합하고, AI 학습 코칭의 대화 이력 저장 및 복원 기능을 개선하였다. Ruff, Black, ESLint를 활용한 코드 품질 검사 체계를 정비하고, AI 개발 지침 및 테스트 실행 절차를 문서화하였다. 자동 테스트 30개 통과 결과와 Pull Request 병합 증빙을 확보하였다. |
|      |             |                                |                                                                                                                                                                                                    |

- 협업 방식: 기능별 브랜치 → Pull Request → 코드 리뷰 → `main` 병합
- 팀원별 실제 기여도 증빙: **[작성 예정: PR 목록, Commit 이력, 담당 기능, 테스트 기록]**

- GitHub 기여 확인: [Repository contributors](https://github.com/bigpark61/Odyssey_DevCoach/graphs/contributors) · [Pull requests](https://github.com/bigpark61/Odyssey_DevCoach/pulls)

## 3. 주요 기능 및 구현 범위

아래는 구현된 기능 및 구현범위입니다. 

| 구분       | 기능                |      구현 설명                                         |
| -------- | ----------------- | -------------------------------------------------- |
| 계정·프로필   | 회원가입·로그인·비밀번호 재설정 | 이메일/비밀번호, 필수 동의, HttpOnly 세션 쿠키, 30분 만료 1회용 재설정 링크 |
| 학습자 관리   | 프로필 생성·수정         | 학습자 기본 정보 관리                            |
| 역량 진단    | 22문항 평가           | 객관식 20 + 서술형 2, 중단 후 이어하기, 역량 피드백                  |
| AI 채점    | 서술형 평가            | 원인 이해 4점, 해결책 4점, 명확성 2점의 평가 기준을 이용한 AI 채점         |
| 대시보드     | 미션·사전진단 현황        | 공개 미션 진행 상태와 진단 결과, AI 코칭·GitHub 진단 바로가기 |
| AI Coach | RAG 기반 질의응답       | 학습 자료 검색 및 계정별 대화 이력 |
| 미사용 기능    | 학습계획         | API와 데이터는 유지하지만 현재 학습자 화면에서는 사용하지 않음 |
| 미션       | 주차별 미션과 결과 제출     | 관리자가 2주 단위 미션 공개, 학습자가 GitHub URL 등록 및 직접 완료 처리 |
| 운영       | 관리자 대시보드          | 사용자 계정의 `role`이 `admin`인 경우 관리자 API 접근 가능       |

## 4. 기술 스택

| 구분           | 기술                                  | 용도                      |
| ------------ | ----------------------------------- | ----------------------- |
| Backend      | Python 3.12+, FastAPI, Uvicorn      | REST API 및 서버 실행        |
| Frontend     | 웹 브라우저 기반 UI, JavaScript            | 사용자 화면 및 API 호출         |
| Database     | Neon PostgreSQL / 로컬 SQLite         | 사용자, 평가, 학습계획 및 활동 데이터  |
| DB Migration | Alembic                             | PostgreSQL 스키마 변경 관리    |
| LLM          | OpenAI API 호환 인터페이스                 | 서술형 채점, AI Coach, 계획 생성 |
| 기본 모델        | `gpt-4o-mini` (`OPENAI_MODEL` 기본값)  | 환경변수로 변경 가능             |
| Retrieval    | BM25, `backend/knowledge/` Markdown | 키워드 기반 관련 학습자료 검색       |
| 외부 연동        | 읽기 전용 Tool Calling                  | 학습자료 검색, 개인 진도·과제 조회    |
| 배포           | Vercel                              | 공개 웹 서비스 배포             |
| 코드 품질        | Ruff, Black, ESLint                 | 정적 검사·포맷 검증             |
| 테스트          | Python unittest, 컴파일 검사             | 자동 검증                   |
| 협업           | Git, GitHub, Pull Request           | 소스 관리 및 팀 협업            |

## 5. 시스템 아키텍처

```mermaid
flowchart LR
  B[브라우저<br/>frontend/ 정적 화면] -->|HttpOnly 세션 쿠키| A[FastAPI<br/>backend/main.py<br/>Vercel]
  A --> D[(Neon PostgreSQL<br/>로컬: SQLite)]
  A --> S[(Neon Object Storage<br/>첨부파일)]
  A --> L[OpenAI 호환 LLM API]
  A --> K[backend/knowledge/<br/>Markdown 학습자료]
  A --> M[SMTP<br/>비밀번호 재설정 메일]
```

**설계 원칙**

- 브라우저에 LLM API 키나 DB 접속정보를 노출하지 않음
- 사용자 데이터 조회는 로그인한 사용자 범위로 제한
- AI 생성 학습계획은 검증 후 반영하며, 오류 시 규칙 기반 결과 유지
- DB 스키마 변경은 Alembic 마이그레이션으로 별도 수행

## 6. 핵심 AI 기술

### 6.1 AI Agent 및 Tool Calling

**적용 목적:** 학습자의 질문을 이해하고, 필요한 학습자료나 본인의 진행 정보를 도구로 조회한 후 답변에 활용합니다.

```mermaid
sequenceDiagram
  participant U as 학습자
  participant A as FastAPI
  participant L as LLM
  participant T as 읽기 전용 도구
  U->>A: 질문
  A->>L: 질문 + 대화 이력 + 도구 정의
  L->>A: 도구 호출 요청
  A->>T: search_learning_resources / get_my_learning_progress / list_my_tasks
  T-->>A: 로그인 사용자 본인 데이터·학습자료
  A->>L: 도구 결과 전달
  L-->>A: 출처 [source_id]가 포함된 답변
  A-->>U: 답변 표시 및 대화 이력 저장
```

**중요:** 현재 도구는 **읽기 전용**이며 Agent가 계획이나 진도를 직접 수정하지 않습니다. 따라서 자율 실행형 Agent의 완성으로 보기는 어려운 상황입니다.

### 6.2 RAG 파이프라인

**적용 목적:** LLM의 일반 지식에만 의존하지 않고, 프로젝트가 제공하는 학습자료를 검색해 출처 기반 답변을 생성합니다.

```mermaid
flowchart LR
  Q[학습자 질문] --> R[BM25 검색<br/>backend/knowledge/*.md]
  R --> C[상위 문서 조각 + source_id]
  C --> G[LLM 답변 생성]
  G --> O[출처가 표시된 답변]
```

- **자료원:** `backend/knowledge/`의 선별된 Markdown 자료
- **검색 방식:** BM25 기반 어휘 검색(lexical retrieval)
- **생성 방식:** 검색 결과를 LLM 입력 문맥으로 전달
- **출처 처리:** 채팅 응답에 자료 출처 ID 표시
- **한계:** 임베딩·벡터DB 검색, 외부 문서 자동 수집은 현재 구현 범위가 아님

### 6.3 필수구현 기능 증빙

### **1. 필수 기술별 증빙 결과**

| 구분    | AI Agent             | RAG                    |
| ----- | -------------------- | ---------------------- |
| 핵심 기술 | LLM Tool Calling     | BM25 검색 증강 생성          |
| 구현 목적 | 개인별 학습진도 기반 코칭       | 학습자료 검색 및 근거 기반 답변     |
| 데이터   | 진도, 과제               | `backend/knowledge/` Markdown 학습자료 |
| 구현 위치 | `backend/agent.py`의 읽기 전용 도구 3종 | `backend/knowledge.py`의 BM25 검색 |
| 출력    | 로그인 사용자 본인 정보 기반 답변  | `[source_id]` 출처 표시       |

### **실행 증빙**

Odyssey DevCoach 운영 화면 기준의 AI Agent 도구 호출 화면과 RAG 출처 표시 화면은 **[캡처 후 첨부 예정]**입니다. ([12. 제출 전 점검표](#12-제출-전-점검표) 참고)

### 6.4 AI 사용 범위와 안전장치

- 객관식은 정답표 비교, 서술형은 LLM 평가 기준 활용
- LLM 출력은 검증 후 사용하며 실패 시 규칙 기반 학습계획 유지
- API 키는 서버 측 환경변수로 관리
- AI 생성 내용은 오류가 있을 수 있으므로 학습자 확인 필요

## 7. 설치 및 실행

### 7.1 사전 준비

- Python **3.12 이상**
- Git
- 선택: `uv`, Node.js **24 이상 권장**(개발 품질 검사 시)
- 선택: Neon PostgreSQL 연결정보, OpenAI API 키, SMTP 정보

### 7.2 소스 내려받기

```powershell
git clone https://github.com/bigpark61/Odyssey_DevCoach.git
cd Odyssey_DevCoach
```

### 7.3 Windows PowerShell: 가상환경 및 설치

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

### 7.4 로컬 실행

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload
```

또는 `uv` 사용 시:

```powershell
uv run --with-requirements requirements.txt uvicorn backend.main:app --reload
```

- 서비스: http://127.0.0.1:8000
- API 문서: http://127.0.0.1:8000/docs
- `DATABASE_URL` 미설정 시 로컬 SQLite `data/devcoach.db` 사용

### 7.5 환경변수

아래 값은 **설정 예시**이며 실제 인증정보를 README나 Git에 기록하지 마세요.

```dotenv
# PostgreSQL 운영 DB(미설정 시 로컬 SQLite 사용)
DATABASE_URL=postgresql://<user>:<password>@<pooled-host>/<database>
DATABASE_URL_UNPOOLED=postgresql://<user>:<password>@<direct-host>/<database>
COOKIE_SECURE=true

# 첨부파일 저장소(Neon Object Storage, 비공개 버킷) — 모두 필수
STORAGE_BUCKET=odyssey-attachments
NEON_STORAGE_ENDPOINT=<branch-storage-endpoint>
NEON_STORAGE_REGION=<storage-region>   # 필수(누락 시 서명 오류)
NEON_STORAGE_ACCESS_KEY_ID=<storage-access-key>
NEON_STORAGE_SECRET_ACCESS_KEY=<storage-secret-key>

# AI
OPENAI_API_KEY=<your-secret-api-key>
OPENAI_MODEL=gpt-4o-mini
# OPENAI_BASE_URL=<optional-compatible-provider-url>

# 비밀번호 재설정 메일(필요 시)
APP_BASE_URL=https://<your-deployment-domain>
SMTP_HOST=<smtp-host>
SMTP_PORT=<smtp-port>
SMTP_FROM=<sender-email>
SMTP_USERNAME=<smtp-user>
SMTP_PASSWORD=<smtp-password>
SMTP_USE_SSL=false

```

- `.env` 파일은 Git 추적 대상에서 제외해야 합니다.
- 운영 HTTPS에서는 `COOKIE_SECURE=true`를 사용합니다.
- 로컬 비밀번호 재설정 시험은 `PASSWORD_RESET_DEV_MODE=true`를 사용할 수 있으나 **운영 배포에서 금지**합니다.
- OpenAI API 키가 없으면 AI 채점·Agent 채팅은 설정 오류를 반환할 수 있습니다. 일부 규칙 기반 기능은 유지됩니다.
- 미션 첨부파일은 미션당 1개, 최대 1 MiB(1,048,576바이트)입니다. 파일은 비공개 Neon Object Storage 버킷에 저장하고, 로그인한 사용자가 공개 미션의 파일을 다운로드할 수 있습니다. 관리자만 첨부파일을 변경할 수 있습니다.
- 공지사항 첨부파일은 게시글당 최대 2개, 파일당 최대 2 MiB(2,097,152바이트)입니다. 관리자만 등록·삭제할 수 있고 로그인한 사용자는 다운로드할 수 있습니다. 게시글과 첨부 메타데이터는 PostgreSQL에, 파일은 같은 비공개 버킷에 저장됩니다.
- 저장소 설정 전에 Neon 프로젝트와 브랜치를 확인하고, `neon.ts`의 버킷을 해당 브랜치에 배포해야 합니다. `neon deploy`는 원격 리소스와 로컬 환경 파일을 변경하므로 대상과 기존 설정을 확인한 후 실행하세요. Neon이 제공하는 엔드포인트·리전·액세스 키·시크릿 키를 `NEON_STORAGE_ENDPOINT`, `NEON_STORAGE_REGION`, `NEON_STORAGE_ACCESS_KEY_ID`, `NEON_STORAGE_SECRET_ACCESS_KEY`로 서버 환경에 설정하고 `STORAGE_BUCKET`을 버킷 이름으로 설정합니다. **리전(`NEON_STORAGE_REGION`)도 필수**입니다. Vercel에는 서버 측 비밀 환경변수로 설정하세요. Vercel(AWS Lambda)은 `AWS_*` 이름을 런타임용으로 예약하므로 `AWS_*` 이름은 사용하지 않으며, 서버도 읽지 않습니다. 하나라도 없으면 첨부파일 요청이 503을 반환하고, 서버 로그에 누락된 변수 **이름**만 기록됩니다(값은 기록하지 않음).
- 공통 버킷은 `missions/mission-01/` 등 미션별 객체 경로를 사용합니다. 향후 제출물, 자료, 평가 및 프로필에는 각각 `submissions/`, `materials/`, `evaluations/`, `profiles/` 접두사를 사용할 수 있지만 해당 기능은 아직 구현되지 않았습니다.

### 7.6 PostgreSQL 마이그레이션

`DATABASE_URL_UNPOOLED`에 직접 연결 문자열을 설정한 후:

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
```

PostgreSQL 스키마는 서버 시작 시 자동 변경되지 않습니다. 첫 배포 및 스키마 변경 배포 전에 마이그레이션이 필요합니다.

첨부파일에는 `0007_mission_attachments`와 `0008_board_attachments` 마이그레이션이 필요합니다. `0009_complete_submitted_missions`는 이전 방식에서 제출만 하고 완료 버튼을 누르지 않은 미션 제출(`submitted`)을 완료(`completed`)로 바꿉니다. 되돌릴 수 없는 데이터 변경입니다. 운영 DB에 적용하기 전 대상 DB를 확인하고 백업 및 테스트 브랜치에서 검증하세요.

미션 기능은 `0005_odyssey_missions` 마이그레이션이 필요합니다. 관리자 화면에서 공개·초안·보관 미션을 확인하고 미션을 등록할 수 있습니다. 현재 미션은 2주 단위로 최대 4개입니다. 관리자는 `학습하기`에서 자신의 프로필과 진단을 등록하고 일반 학습자처럼 공개 미션을 수행할 수 있습니다. 학습계획 생성이나 승인은 필요하지 않습니다. 학습자가 GitHub에 직접 올린 미션 결과의 URL을 제출하면 해당 미션은 바로 완료로 처리됩니다. 잘못 제출한 경우 다시 제출할 수 있으며 제출 이력은 회차별로 남습니다. 이 기능은 GitHub에 파일을 업로드하거나 미션을 자동 평가하지 않습니다.

### 7.7 코드 품질 및 자동 테스트

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
npm ci
.\.venv\Scripts\python.exe scripts/check_quality.py
.\.venv\Scripts\python.exe scripts/check_quality.py --test
```

검사 스크립트는 소스를 자동 수정하지 않으며, Ruff·Black·ESLint와 `--test` 실행 시 unittest·Python 컴파일을 검사합니다. `npm run build`는 이 저장소에서 **프론트엔드 번들 빌드가 아니라 Python 백엔드 컴파일 검사**입니다.

## 8. 테스트 및 검증 결과

### 8.1 검증 기록

| 일자 | 검증 항목 | 결과 | 비고 |
|---|---|---|---|
| 2026-12-04 | Python unittest (`tests/`) | **40개 테스트 통과** | Windows, 로컬 SQLite |
| 2026-12-04 | Ruff lint | 통과 | |
| 2026-12-04 | ESLint (`npm run lint`) | 통과 | `--max-warnings 0` |
| 2026-12-04 | Black 포맷 검사 | **미통과 (3개 파일)** | `backend/main.py`, `backend/storage.py`, `migrations/versions/0005_odyssey_missions.py` 포맷 정리 필요 |
| 2026-12-04 | 운영 `/api/health` | 정상 응답 | https://odyssey-devcoach.vercel.app/api/health |

- 위 결과는 **기록 시점**의 `main` 기준이며, 이후 변경이나 운영 배포의 통과를 자동 보장하지 않습니다.


## 9. 실사용자 테스트 및 피드백

### 9.1 테스트 개요

| 항목 | 입력란 |
|---|---|
| 테스트 목적 | 회원가입, 수준진단, 미션 수행, AI Coach 사용성 및 신뢰성 검증 |
| 테스트 기간 | **[YYYY-MM-DD ~ YYYY-MM-DD]** |
| 테스트 인원 | **[실제 인원: 최소 5명 이상 권장]** |
| 대상 사용자 | **[학습자 유형·선정 기준]** |
| 테스트 환경 | **[배포 URL·브라우저·기기]** |
| 조사 방법 | **[실사용 관찰 / 설문 / 인터뷰]** |
| 개인정보 처리 | 익명 ID 사용, 필요한 동의 확보, 민감정보·비밀번호 수집 금지 |

### 9.2 사용자 피드백 

사용자 피드백은 아래 별도 문서로 제출함
사용자 20명 등록, 5명에 대한 심층의견 접수 및 분석

[[사용자 피드백 정리]]

## 10. 배포 및 관련 링크

| 항목            | 링크                                         | 상태                                  |
| ------------- | ------------------------------------------ | ----------------------------------- |
| GitHub 저장소    | https://github.com/bigpark61/Odyssey_DevCoach | 확인 완료                         |
| 공개 서비스        | https://odyssey-devcoach.vercel.app        | 확인 완료                               |
| API 상태 확인     | https://odyssey-devcoach.vercel.app/api/health | 확인 완료 (`{"status":"ok"}`)          |
| API 문서(로컬)    | http://127.0.0.1:8000/docs                 | 로컬 실행 시 확인                          |
| 프로젝트 기획서      | **[GitHub `/docs` 프로젝트기획안]**               | 작성 완료                               |
| 기능 요구사항 명세서   | **[GitHub `/docs` 기능모듈설계서]**               | 작성 완료                               |
| 사용자 피드백·개선 결과 | **[GitHub `/docs` 사용자피드백]**                | 작성 완료                               |
| 평가자 테스트 계정    | **[별도 안전한 전달 경로 기입]**                      | 작성 완료                               |

> 테스트 계정의 실제 비밀번호는 공개 README에 적지 마세요.

## 11. 보안·개인정보 및 AI 사용 고지

- 비밀번호는 서버에서 PBKDF2 해싱하여 관리하며, 세션은 HttpOnly 쿠키를 사용합니다.
- 비밀번호 재설정 토큰은 1회용·30분 만료이며 변경 후 기존 세션을 무효화합니다.
- 필수 개인정보 동의 기록을 수집하며, **실제 동의 문구·보관기간·삭제 절차는 최종 확인 필요**합니다.
- API 키, SMTP 비밀번호, DB 연결 문자열은 `.env` 또는 배포 서비스의 비밀 환경변수에 저장합니다.
- AI가 생성한 서술형 평가·학습계획·코칭 답변은 **AI 생성 결과**임을 사용자에게 명확히 알리는 UI가 있는지 **확인 필요**합니다.
- AI Coach의 Tool Calling은 로그인 사용자 본인 정보 조회로 제한하며, 학습계획·진도 변경 권한은 부여하지 않습니다.
- 이메일 주소 자체 검증(email verification)은 현재 MVP에서 제공되지 않습니다.

## 12. 제출 전 점검표 

### 12.1 제출 전 점검표

- [ ] 팀원 3명의 실제 이름, 역할, GitHub 기여 증빙 확정
- [ ] 기획서·요구사항 명세서·발표자료·피드백 문서를 `/docs`에 정리
- [ ] 배포 서비스와 `/api/health` 직접 접속 검증
- [ ] 데이터베이스 마이그레이션 및 테스트 계정 확인
- [ ] AI Agent 도구 호출 화면·로그 캡처
- [ ] RAG 검색 결과와 실제 출처 문서 대응 검증
- [ ] Long-term Memory로 주장할 이력 저장·재조회·활용 범위 명확화
- [ ] 필수 기능 E2E 테스트 실행 및 결과 캡처
- [ ] **실사용자 5명 이상** 테스트·피드백·개선·재검증 증빙 작성
- [ ] 개인정보 동의, AI 생성물 고지, 비밀정보 노출 여부 점검
- [ ] 현재 `main` 기준 품질 검사 재실행

