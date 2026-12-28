# Photography Master · 사진으로 배우는 3D 사진 게임 (한국어판)

브라우저에서 바로 즐기는 3D 사진 게임이자 사진 강좌입니다. 카메라와 렌즈를 고르고, 여덟 곳의 장소를 걸어 다니며, 직접 찍은 사진으로 배웁니다.

**▶ 플레이: <https://sigco3111.github.io/photographymaster/>**

데스크톱 브라우저(WebGL 2)를 권장합니다. 사진과 진행 상황은 브라우저 안에만 저장되고 어디로도 전송되지 않습니다.

![타이틀 화면](docs/screenshots/title.png)

## 어떤 게임인가

- **장소를 고르고 걸어 다닙니다.** 조명이 켜진 축구장, 새벽의 고산 호수, 해질녘의 카페 거리, 야시장, 결혼식장까지 여덟 곳입니다.
- **실제 카메라처럼 동작합니다.** 조리개·셔터·ISO·화이트 밸런스·초점을 직접 다루고, 사진은 그 설정대로 렌더링됩니다. 흐림, 움직임, 노이즈, 별 모양 빛갈래가 모두 설정에서 나옵니다.
- **미션과 코칭이 있습니다.** 사진마다 점수와 함께 "무엇이 좋았고 다음에 무엇을 해볼지" 알려 줍니다. 막히면 `H`로 힌트를, `J`로 미션 목록을 엽니다.
- **아카데미가 따로 있습니다.** 노출 삼각형부터 접사, 르포 윤리까지 38편의 글과 7개의 조작 가능한 데모. 게임을 하지 않아도 읽을 수 있습니다.
- 카메라 18종, 렌즈 38종. 브랜드는 모두 가상이지만 각자의 성격과 한계가 있습니다.

![장소 고르기](docs/screenshots/stages.png)

## 조작

| 키 | 동작 |
|---|---|
| `W` `A` `S` `D`, 마우스 | 걷고 둘러보기 |
| 두 손가락 스와이프, 방향키 | 마우스 없이 둘러보기 |
| 오른쪽 클릭 또는 `F` | 카메라 들기/내리기 (`Esc`로도 내립니다) |
| 클릭 | 사진 찍기. 걸으면서도 됩니다 |
| 클릭 유지 | 걸을 때 먼저 겨누고, 놓으면 촬영 |
| `Tab` | 설정 고르기 도움말 |
| `Shift` | 사람에 초점 고정, 다시 누르면 해제 |
| `Q` `E` / `Z` `X` / `T` `Y` | 조리개 / 셔터 속도 / ISO |
| `7` `8` `9` `L` | 삼각대 / ND 필터 / 편광 필터 / 플래시 |
| 마우스 휠, `+` `-` | 줌 |
| `H` `J` `G` `P` | 힌트 / 미션 / 장비 / 마지막 사진 |

전체 목록은 메인 메뉴의 정보(About)에 있습니다.

![장비 고르기](docs/screenshots/gear.png)

![촬영 화면과 미션](docs/screenshots/hud.png)

## 한국어판에서 바뀐 것

- **화면 전체 번역.** 메뉴, 장소 카드, 장비 화면, 촬영 중 HUD, 미션 브리핑·힌트, 사진 리뷰와 코칭 문구, 아카데미 38편 본문, 카메라·렌즈 설명까지 한국어로 옮겼습니다. 내부 식별자(장소 id, 렌즈 마운트, 저장 키)는 원작 그대로 두었습니다.
- **한국어 폰트.** Noto Sans KR / Noto Serif KR을 추가해 한글이 깨지지 않습니다.
- **음악 교체.** 원작의 음원(Suno 제작)은 재배포가 허용되지 않아, 공개 배포가 가능한 CC0 트랙으로 모두 바꿨습니다. 아래 "음악" 항목을 참고하세요. 원작 음원은 이 저장소에 포함되어 있지 않습니다.
- 게임 로직, 렌더링, 미션 조건, 점수 체계는 원작과 동일합니다.

## 원작과 라이선스

- 원작: **Photography Master** by [Ramon Linares](https://github.com/RamonLinares/photographymaster) (원본 저장소)
- 이 저장소는 원작을 한국어로 옮긴 **비공식 한국어판**입니다. 원작자의 요청이 있으면 즉시 내리겠습니다.
- 사람과 동작 데이터: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT)
- 지면, 식물, 벽돌, 하늘: [Poly Haven](https://polyhaven.com) (CC0)
- 그 밖의 라이선스 전문은 빌드에 포함된 [`licenses.txt`](public/licenses.txt)에 있습니다.

### 음악 (한국어판)

원작 음악을 대신해 아래 CC0 트랙을 사용했습니다. 모두 퍼블릭 도메인(CC0 1.0)이라 재배포에 제약이 없고, 출처는 다음과 같습니다.

| 파일 | 곡 | 작가 | 출처 |
|---|---|---|---|
| `menu.m4a` | Menu Music | Tempel | [OpenGameArt](https://opengameart.org/content/menu-music) |
| `strings.m4a` | Emotional piano loop | LifeDisarmoniA | [OpenGameArt](https://opengameart.org/content/emotional-piano-loop) |
| `waltz.m4a` | October Jazz | Pro Sensory | [OpenGameArt](https://opengameart.org/content/october-jazz) |
| `vinyl.m4a` | Chill lofi inspired | isaiah658 | [OpenGameArt](https://opengameart.org/content/chill-lofi-inspired) |
| `band.m4a` | Twists | Alexander Ehlers (FacadeGaikan) | [Free Music Pack](https://opengameart.org/content/free-music-pack) |
| `guitar-busker.m4a` | Spacetime | Alexander Ehlers (FacadeGaikan) | [Free Music Pack](https://opengameart.org/content/free-music-pack) |

![불러오는 중](docs/screenshots/loading.png)

## 개발자용

```bash
npm install
npm run dev      # http://localhost:5199
npm run build    # 정적 배포용 (docs/ 폴더에 생성)
```

이 저장소는 GitHub Pages로 `main` 브랜치의 `docs/` 폴더를 배포합니다. 빌드 결과를 함께 커밋해야 사이트가 갱신됩니다.

거의 모든 그래픽과 소리는 코드로 생성됩니다. 예외는 메뉴에 쓰이는 여덟 장의 장소 사진(게임 안에서 촬영, `tools/stagephoto.mjs`), 위에 적은 Rocketbox 인물과 Poly Haven 재질, 그리고 음악입니다. 빛이 벽과 사람 사이에서 튀는 계산은 미리 구워 `src/assets/gi`에 저장되어 있습니다.

- [dev-docs/ARCHITECTURE.md](dev-docs/ARCHITECTURE.md): 구조와 규칙
- [dev-docs/STAGE_GUIDE.md](dev-docs/STAGE_GUIDE.md): 장소 만드는 법
- [dev-docs/kits](dev-docs/kits): 사람, 동물, 식물, 건물, 하늘, 소리

영문 원문 문서는 [README.en.md](README.en.md)에 있습니다.
