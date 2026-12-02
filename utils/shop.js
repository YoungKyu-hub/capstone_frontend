// 포인트 상점 — 지금은 '프로필 테두리'만
//
// 포인트는 서버만 바꿀 수 있어서(보안 규칙), 구매·장착은 서버 함수로 처리:
//   buy_item({ itemId })   → 포인트 차감 + users.inventory 에 추가 + 바로 장착
//   equip_item({ itemId }) → users.equipped.frame 변경 (itemId 가 null 이면 해제)
// ⚠️ 가격은 서버 shop.py 의 SHOP_ITEMS 가 진짜 기준. 여기 값을 바꾸면 서버도 같이 바꾸기
import { httpsCallable } from "firebase/functions";
import { functions } from "../firebase";

// style: 테두리 모양
//   color  바깥 선 색 / width 바깥 선 두께 / dash "solid" | "dashed" | "dotted"
//   inner  안쪽 선 { color, width } (두 겹 테두리) / gap 바깥 선과 사진 사이 여백
export const FRAMES = [
    {
        id: "frame_orange",
        name: "픽보 오렌지",
        desc: "픽보 대표 색으로 깔끔하게 한 줄 둘러요",
        price: 500,
        style: { color: "#E8826B", width: 3, dash: "solid", gap: 3 },
    },
    {
        id: "frame_navy",
        name: "더블 네이비",
        desc: "남색과 흰색 두 겹 테두리예요",
        price: 1000,
        style: { color: "#4F7FD9", width: 3, dash: "solid", gap: 2, inner: { color: "#FFFFFF", width: 1.5 } },
    },
    {
        id: "frame_stitch",
        name: "야구공 실밥",
        desc: "야구공 실밥처럼 빨간 점선을 둘러요",
        price: 1500,
        style: { color: "#E04848", width: 3, dash: "dashed", gap: 3, inner: { color: "#FFFFFF", width: 2 } },
    },
    {
        id: "frame_mint",
        name: "그라운드 민트",
        desc: "잔디 색 굵은 테두리예요",
        price: 2000,
        style: { color: "#3BA98B", width: 5, dash: "solid", gap: 3 },
    },
    {
        id: "frame_gold",
        name: "챔피언 골드",
        desc: "우승 트로피 같은 금색 두 겹 테두리예요",
        price: 3000,
        style: { color: "#E6B84C", width: 4, dash: "solid", gap: 2, inner: { color: "#8A6A1E", width: 2 } },
    },
];

export const frameOf = (id) => FRAMES.find((f) => f.id === id) || null;

// 서버 오류 → 화면에 보여 줄 문장
function message(e) {
    const m = e?.message || "";
    if (/point/i.test(m)) return "포인트가 부족해요";
    if (/owned/i.test(m)) return "이미 가지고 있는 테두리예요";
    if (/unauthenticated/i.test(e?.code || m)) return "로그인이 필요해요";
    if (/not-found|not found/i.test(e?.code || m)) return "상점 서버가 아직 준비되지 않았어요";
    return "잠시 후 다시 시도해 주세요";
}

export async function buyItem(itemId) {
    try {
        const res = await httpsCallable(functions, "buy_item")({ itemId });
        return res.data; // { ok, point, itemId }
    } catch (e) {
        throw new Error(message(e));
    }
}

export async function equipItem(itemId) {
    try {
        const res = await httpsCallable(functions, "equip_item")({ itemId: itemId || null });
        return res.data; // { ok, frame }
    } catch (e) {
        throw new Error(message(e));
    }
}
