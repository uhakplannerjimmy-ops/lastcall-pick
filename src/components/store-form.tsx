"use client";

import { useState } from "react";
import { saveMyStore, type Store } from "@/lib/deals-api";
import { geocode, hasMapKey } from "@/lib/kakao";
import { toCoords } from "@/lib/store-location";
import { AddressSearch } from "./address-search";

const inputClass = "mt-1 min-h-12 w-full rounded-lg border border-line bg-white px-3 py-2 text-base";

/** 가게 최초 등록과 정보 수정에 함께 쓴다. */
export function StoreForm({ store, onSaved }: { store: Store | null; onSaved: (store: Store) => Promise<void> | void }) {
  const [name, setName] = useState(store?.name ?? "");
  const [address, setAddress] = useState(store?.address ?? "");
  const [detail, setDetail] = useState(store?.addressDetail ?? "");
  const [phone, setPhone] = useState(store?.phone ?? "");
  const [searching, setSearching] = useState(false);
  const [manual, setManual] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // 핀을 찾지 못했다고 안내한 주소. 같은 주소로 다시 누르면 좌표 없이 저장한다.
  const [unlocated, setUnlocated] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!name.trim()) return setMessage("가게 이름을 입력해 주세요.");
    if (!address.trim()) return setMessage("주소 검색으로 가게 주소를 선택해 주세요.");
    setMessage(null);
    setSaving(true);
    try {
      // 주소가 바뀌면 예전 좌표를 버리고 새로 구해, 주소와 핀이 어긋나지 않게 한다.
      const unchanged = store?.address === address.trim();
      const known = unchanged ? toCoords(store?.lat, store?.lng) : null;
      const coords = known ?? (await geocode(address.trim()));
      if (hasMapKey && !coords && unlocated !== address.trim()) {
        setUnlocated(address.trim());
        setMessage(
          "이 주소의 지도 위치를 찾지 못했어요. 주소 검색으로 다시 선택해 주세요. 그대로 쓰려면 저장을 한 번 더 눌러주세요.",
        );
        return;
      }
      const saved = await saveMyStore(
        { name, address, addressDetail: detail, phone, lat: coords?.lat ?? null, lng: coords?.lng ?? null },
        store?.id,
      );
      await onSaved(saved);
    } catch (error) {
      console.error("가게 저장 실패", error);
      setMessage("가게 정보를 저장하지 못했어요. 로그인 상태와 인터넷 연결을 확인하고 다시 눌러주세요.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-3">
      <label className="block text-sm font-medium">
        가게 이름 *
        <input
          required
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="예: 우리 동네 빵집"
          className={inputClass}
        />
      </label>

      <div>
        <label className="block text-sm font-medium">
          가게 주소 (도로명) *
          <input
            readOnly={!manual}
            maxLength={120}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            onClick={() => !manual && setSearching(true)}
            placeholder={manual ? "예: 인천 서구 완정로 10" : "주소 검색을 눌러 선택해 주세요"}
            className={inputClass}
          />
        </label>
        <button
          type="button"
          onClick={() => {
            setManual(false);
            setSearching((open) => !open);
          }}
          className="mt-2 min-h-11 w-full rounded-lg border border-brand text-sm font-semibold text-brand active:bg-brand-soft"
        >
          {searching ? "주소 검색 닫기" : "주소 검색"}
        </button>
        {searching && (
          <AddressSearch
            onSelect={(selected) => {
              setAddress(selected);
              setSearching(false);
              setMessage(null);
            }}
            onFail={() => {
              setSearching(false);
              setManual(true);
              setMessage("주소 검색을 열 수 없어요. 도로명 주소를 직접 입력해 주세요.");
            }}
          />
        )}
      </div>

      <label className="block text-sm font-medium">
        상세 위치 (선택)
        <input
          maxLength={80}
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
          placeholder="예: 상가 1층 103호, 정문 옆"
          className={inputClass}
        />
      </label>

      <label className="block text-sm font-medium">
        연락처 (선택)
        <input
          type="tel"
          maxLength={30}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="예: 032-000-0000"
          className={inputClass}
        />
      </label>

      {message && (
        <p role="alert" className="text-sm text-urgent">
          {message}
        </p>
      )}
      <button
        type="submit"
        disabled={saving}
        className="min-h-12 w-full rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {saving ? "저장 중…" : store ? "가게 정보 저장" : "내 가게 등록하기"}
      </button>
    </form>
  );
}
