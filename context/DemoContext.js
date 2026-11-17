// 시연 모드 — 시즌이 끝나 예측할 경기가 없을 때 발표용
// 기준일(리그별)을 '오늘'로 보고: 그날·이후 경기는 아직 안 한 경기처럼 예측, 이전 경기는 결과 표시
// '결과 공개'를 누르면 서버가 그날 시연 예측을 채점하고 기준일이 다음 경기일로 넘어감
import React, { createContext, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "pickbo.demoMode";
const DemoContext = createContext(null);

export function DemoProvider({ children }) {
    const [demo, setDemo] = useState({ enabled: false, dates: {} }); // dates: { kbo: "2026-06-04", futures: … }

    useEffect(() => {
        AsyncStorage.getItem(KEY)
            .then((raw) => raw && setDemo({ enabled: false, dates: {}, ...JSON.parse(raw) }))
            .catch(() => {});
    }, []);

    const save = (next) => {
        setDemo(next);
        AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
    };
    const setEnabled = (enabled) => save({ ...demo, enabled });
    const setDate = (league, date) => save({ ...demo, dates: { ...demo.dates, [league]: date } });

    return <DemoContext.Provider value={{ demo, setEnabled, setDate }}>{children}</DemoContext.Provider>;
}

export const useDemo = () => useContext(DemoContext) || { demo: { enabled: false, dates: {} }, setEnabled() {}, setDate() {} };
