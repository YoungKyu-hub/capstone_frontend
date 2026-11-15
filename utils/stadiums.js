// ===== 구장 정보 (일정 표의 구장 이름 → 정식 이름·돔 여부·방향) =====
// cfBearing: 홈플레이트에서 중견수 쪽 방위각(도) — data/predictMock.js 에서 옮긴 임시값, 실제 구장 방향 확인 필요
// station: 날씨 관측소 (백엔드 importer/weather.py 와 같게)
import { STADIUMS } from "../data/predictMock";

export const STADIUM_INFO = {
    잠실: { name: "잠실야구장", dome: false, cfBearing: 0, station: "서울" },
    고척: { name: "고척스카이돔", dome: true, cfBearing: 0, station: "서울" },
    문학: { name: "인천SSG랜더스필드", dome: false, cfBearing: 20, station: "인천" },
    수원: { name: "수원 KT위즈파크", dome: false, cfBearing: 45, station: "수원" },
    대전: { name: "대전 한화생명 볼파크", dome: false, cfBearing: 350, station: "대전" },
    대구: { name: "대구 삼성라이온즈파크", dome: false, cfBearing: 15, station: "대구" },
    광주: { name: "광주-기아 챔피언스 필드", dome: false, cfBearing: 30, station: "광주" },
    사직: { name: "사직야구장", dome: false, cfBearing: 340, station: "부산" },
    창원: { name: "창원NC파크", dome: false, cfBearing: 10, station: "창원" },
    // 제2 구장
    포항: { name: "포항야구장", dome: false, cfBearing: 0, station: "포항" },
    울산: { name: "울산 문수야구장", dome: false, cfBearing: 0, station: "울산" },
    청주: { name: "청주야구장", dome: false, cfBearing: 0, station: "청주" },
    // 퓨처스(2군) 구장 — cfBearing 은 아직 확인 안 한 임시값(0)
    "이천(LG)": { name: "LG챔피언스파크(이천)", dome: false, cfBearing: 0, station: "이천" },
    "이천(두산)": { name: "두산베어스파크(이천)", dome: false, cfBearing: 0, station: "이천" },
    강화: { name: "강화 SSG퓨처스필드", dome: false, cfBearing: 0, station: "강화" },
    고양: { name: "고양 국가대표야구훈련장", dome: false, cfBearing: 0, station: "서울" },
    서산: { name: "서산 한화이글스 전용훈련장", dome: false, cfBearing: 0, station: "서산" },
    익산: { name: "익산야구장", dome: false, cfBearing: 0, station: "전주" },
    함평: { name: "함평 기아챌린저스필드", dome: false, cfBearing: 0, station: "광주" },
    경산: { name: "경산 삼성라이온즈 볼파크", dome: false, cfBearing: 0, station: "대구" },
    문경: { name: "문경 상무야구장", dome: false, cfBearing: 0, station: "문경" },
    마산: { name: "마산야구장", dome: false, cfBearing: 0, station: "창원" },
    상동: { name: "김해 상동야구장", dome: false, cfBearing: 0, station: "부산" },
};

/** 경기(item: { stadium, home }) → 구장 정보. 일정에 구장 이름이 없으면 홈팀 기준 임시값 */
export function stadiumOf(item) {
    if (!item) return null;
    if (STADIUM_INFO[item.stadium]) return STADIUM_INFO[item.stadium];
    // 구장 이름은 있는데 표에 없으면 → 그 이름 그대로 (홈팀 1군 구장으로 잘못 보이지 않게)
    if (item.stadium) return { name: item.stadium, dome: false, cfBearing: 0 };
    return STADIUMS[item.home] || null;
}
