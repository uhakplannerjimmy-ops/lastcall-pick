"use client";

import { useEffect, useState } from "react";

/** 서버가 넘긴 시각으로 시작해 하이드레이션을 맞추고, 이후 30초마다 갱신한다. */
export function useNow(initialNow: number) {
  const [now, setNow] = useState(initialNow);

  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(update, 30_000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return now;
}
