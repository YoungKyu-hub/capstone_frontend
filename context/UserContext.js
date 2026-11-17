import React, { createContext, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../firebase";

export const UserContext = createContext();

export const UserProvider = ({ children }) => {
  // 포인트는 Firestore users/{uid}.point (서버가 승부예측 채점 후 바꿈) — 실시간으로 따라감
  const [point, setPoint] = useState(0);
  const [profile, setProfile] = useState(null);
  const [ownedItems, setOwnedItems] = useState([]);
  // 업적 팝업 잠시 멈춤 (승부예측 '결과 공개' 팝업이 먼저 뜨고 닫힌 뒤에 업적 팝업)
  const [awardHold, setAwardHold] = useState(false);

  const [equipped, setEquipped] = useState({
    profile: null,
    hat: null,
    face: null,
    clothes: null,
    background: null,
    accessory: null,
  });

  useEffect(() => {
    let unsubUser = null;
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (unsubUser) unsubUser();
      unsubUser = null;
      if (!user) {
        setPoint(0);
        setProfile(null);
        return;
      }
      unsubUser = onSnapshot(
        doc(db, "users", user.uid),
        (snap) => {
          const data = snap.data() || {};
          setProfile({ uid: user.uid, ...data });
          setPoint(data.point ?? 0);
        },
        (e) => console.warn("[users] 읽기 실패", e)
      );
    });
    return () => {
      unsubAuth();
      if (unsubUser) unsubUser();
    };
  }, []);

  return (
    <UserContext.Provider
      value={{
        point,
        setPoint,
        profile,
        awardHold,
        setAwardHold,
        ownedItems,
        setOwnedItems,
        equipped,
        setEquipped,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};
