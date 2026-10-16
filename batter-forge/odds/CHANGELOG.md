# 확률 공개 변경 이력 · Probability Disclosure Change History

게임물: **타자 키우기** (Batter Forge) · 패키지 `com.solkim.batterforge`
공개 페이지: [`index.html`](index.html) · 규정: [`../55_PROBABILITY_DISCLOSURE_AND_AD_RULES.md`](../55_PROBABILITY_DISCLOSURE_AND_AD_RULES.md)

---

## 이 문서의 규칙

1. **확률이 바뀔 때마다 한 줄을 추가한다.** 날짜(UTC), 밸런스 버전, 바뀐 표와 행, **이전 값 →
   새 값**, 그리고 그 값을 싣고 나가는 **스토어 빌드 버전**(`versionName`/`versionCode`)을 적는다.
2. **행은 절대 지우지 않는다.** 잘못 적은 줄은 지우는 대신 아래에 정정 줄을 새로 추가하고 어느
   줄을 정정하는지 밝힌다. 이력은 오래된 것이 위, 새로운 것이 아래다.
3. **확률은 원격 설정으로 바꿀 수 없다** (`docs/54` `CMP-02`). 서버가 다른 확률표를 내려보내면
   클라이언트가 `remote_config_rejected=probability` 로 거절한다. 따라서 이 문서의 모든 변경은
   반드시 스토어 빌드와 함께 나간다. 빌드 버전이 비어 있는 줄은 미완성 줄이다.
4. **순서는 페이지보다 먼저다.** 값을 바꾼 뒤 `python3 Tools/odds_page.py` 로 페이지를 다시
   만들고, `python3 Tools/odds_page.py --check` 가 통과하는 것을 확인한 다음, 이 문서에 줄을
   추가하고, 마지막에 공개 사이트에 올린다.
5. 표 자체가 늘거나 줄면(새 확률형 아이템 도입, 기존 표 폐지) 그것도 한 줄로 기록한다. 행 수
   변화는 `python3 Tools/odds_page.py --summary` 출력으로 확인한다.

---

## 이력

### 2026-09-06 · 등급 이름 병기 (확률 변경 없음)

- **밸런스 버전**: `prototype-1.41.0` (확률 값은 2026-09-05 공시와 동일)
- **변경**: 공방 레벨별 장비 등급 표의 열 이름을 "일반(고등학교)"처럼 앱의 등급 칩 이름과 장비 이름을 함께 적었다(`docs/54` DEC-04). 숫자는 바뀌지 않았다.

### 2026-09-05 · 최초 공시

- **밸런스 버전**: `prototype-1.39.0`
- **스토어 빌드**: 출시 전. 최초 스토어 제출 빌드와 함께 공개한다.
- **변경**: 최초 공시. 이전 값 없음.
- **공개한 표와 행 수**:

| § | 표 | 행 수 | JSON 출처 |
| --- | --- | --- | --- |
| 1 | 코치 스카우트 · 등급별 확률 | 4 | `scout.gradeWeightBasisPoints`, `scout.legendaryPityPulls`, `scout.epicPityPulls` |
| 2 | 코치 스카우트 · 코치별 확률 | 16 | `coaches[]`, `scout.gradeWeightBasisPoints`, `scout.pickupPercent`, `scout.pickupRotation` |
| 3 | 각인 재추첨 · 등급별 확률 | 11 | `engraving.gradeWeights`, `engraving.analysisLegendaryBasisPointsPerLevel` |
| 4 | 스카우트 캠프 · 난이도별 등급 확률 | 10 | `scoutCamps[].gradeWeightBasisPoints` |
| 5 | 공방 제작 · 공방 레벨별 등급 확률 | 40 | `forgeRarityTables[].weights`, `legendaryPityCrafts`, `mythicPityCrafts` |

  합계 5개 표 · 81행.

- **함께 공시한 천장·픽업 규칙**:
  - 스카우트 전설 천장 80회, 영웅 이상 보장 10회 (`scout.legendaryPityPulls`, `scout.epicPityPulls`).
  - 스카우트 픽업 지분 50%, 픽업 로테이션 14일, 기준 `2026-08-17` UTC
    (`scout.pickupPercent`, `scout.pickupRotationDays`, `scout.pickupCalendarStartUtc`).
  - 픽업이 아닌 전설을 얻으면 다음 전설은 픽업 확정 (`ScoutCommands.ResolveLegendary`).
  - 공방 전설 천장 250회, 신화 천장 4,000회 (`legendaryPityCrafts`, `mythicPityCrafts`).
    각 천장은 그 공방 레벨에서 해당 등급 확률이 0보다 클 때만 누적된다(전설 11레벨, 신화 20레벨부터).
  - 각인·스카우트 캠프에는 천장이 없다.

---

<!--
다음 줄의 서식:

### YYYY-MM-DD · <한 줄 요약>

- **밸런스 버전**: `prototype-x.y.z` (이전 `prototype-a.b.c`)
- **스토어 빌드**: versionName x.y.z / versionCode N
- **변경**:
  | 표 | 행 | 이전 | 이후 |
  | --- | --- | --- | --- |
  | 코치 스카우트 등급별 | 전설 | 3% | 3.5% |
- **사유**:
- **확인**: `python3 Tools/odds_page.py --check` 통과 · EditMode `DisclosedOddsMatchDrawTests` 통과
-->

### 2026-09-05 · 밸런스 `prototype-1.40.0` — 확률 변경 없음

- **밸런스 버전**: `prototype-1.39.0` → `prototype-1.40.0`
- **스토어 빌드**: 출시 전.
- **변경**: 확률표·천장·픽업 값 변경 없음. 상점 `starterOfferSession` 2 → 1 (`docs/54` MON-02, 비확률 항목). 페이지 헤더의 버전만 갱신.

### 2026-09-05 · 밸런스 `prototype-1.41.0` — 확률 변경 없음

- **밸런스 버전**: `prototype-1.40.0` → `prototype-1.41.0`
- **스토어 빌드**: 출시 전.
- **변경**: 확률표·천장·픽업 값 변경 없음. 장비 마스터리 층 제거 및 공방 품질 ×1.2 흡수, 도감 줄 보너스 전역화 (`docs/23` DEC-08, 비확률 항목).

### 2026-09-07 · 초반 성장·자동 제작 개정 (확률 변경 없음)

- 밸런스: `prototype-1.42.0`, 출시 후보 `1.0.21` / versionCode `24`.
- 첫 리그 권장 전력과 무료 자동 제작 해금 시점, 이전 저장 버전 호환 목록을 개정했다.
- 스카우트·공방 장비·각인·캠프의 공시 확률과 천장은 변경하지 않았다. 공시 페이지의 밸런스 버전만 동기화했다.

### 2026-10-16 · 신인 공방 표 신설 (1.0.49)

- **밸런스 버전**: `prototype-1.42.0` → `prototype-1.43.0`
- **스토어 빌드**: 1.0.49 / Android versionCode 52 / iOS 빌드 7. 사용자 승인·법무 확인 완료(2026-10-16). 페이지는 빌드 제출과 함께 게시한다.
- **새 표**: §6 신인 공방 · 새 저장의 첫 제작 확률 (40행). 새로 시작한 저장의 1~300번째 제작에 적용, 301~600번째는 §5 표준 확률로 직선 이행, 601번째부터 §5와 같다 (신인 3일 여정, `docs/59`).
- **공방 레벨 1 값**: 일반 100% → 65.3%, 고급 0% → 25%, 희귀 0% → 8%, 영웅 0% → 1.5%, 전설 0% → 0.2%, 신화 0% → 0%. 다른 레벨은 레벨 1과의 차이(리프트)를 표준 확률 위에 더한 값이다.
- **새 확정 규칙**: 1번째 제작 희귀 배트(최대 수치), 3번째 제작 영웅 헬멧, 80번째 제작까지 전설이 없으면 80번째 전설(1회), 신규 출석 2일차 보상 뒤 다음 제작 전설 배트(1회).
- §1~§5의 기존 표와 천장은 바뀌지 않았다. 기존 저장에는 적용되지 않는다.
