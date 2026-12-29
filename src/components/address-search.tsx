"use client";

import { useEffect, useRef } from "react";
import { loadPostcode } from "@/lib/kakao";

/** 카카오(다음) 우편번호 검색. 모바일 웹앱에서 팝업이 막히지 않도록 화면 안에 띄운다. */
export function AddressSearch({ onSelect, onFail }: { onSelect: (address: string) => void; onFail: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const handlers = useRef({ onSelect, onFail });

  useEffect(() => {
    handlers.current = { onSelect, onFail };
  });

  useEffect(() => {
    let active = true;
    loadPostcode()
      .then((Postcode) => {
        if (!active || !ref.current) return;
        ref.current.replaceChildren();
        new Postcode({
          width: "100%",
          height: "100%",
          oncomplete: (data) =>
            handlers.current.onSelect(
              data.roadAddress || data.autoRoadAddress || data.jibunAddress || data.address,
            ),
        }).embed(ref.current);
      })
      .catch((error) => {
        console.error("주소 검색 실패", error);
        if (active) handlers.current.onFail();
      });
    return () => {
      active = false;
    };
  }, []);

  return <div ref={ref} className="mt-2 h-[440px] w-full overflow-hidden rounded-lg border border-line bg-white" />;
}
