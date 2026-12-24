"use client";

import { useEffect, useState } from "react";
import { CATEGORIES, todayAt } from "@/lib/deals";
import { createDeal, type Store } from "@/lib/deals-api";
import { resizeImage } from "@/lib/resize-image";

const inputClass = "mt-1 block min-h-12 w-full rounded-lg border border-line bg-white px-3 py-2 text-base font-normal";
const photoButtonClass =
  "flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-line bg-white text-sm font-semibold focus-within:outline-2 focus-within:outline-brand active:bg-brand-soft";

type Photo = { blob: Blob; preview: string };

function toInput(form: FormData) {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const now = Date.now();
  return {
    storeName: text("storeName"),
    storeAddress: text("storeAddress") || null,
    sellerPhone: text("sellerPhone") || null,
    category: text("category"),
    title: text("title"),
    description: text("description"),
    originalPrice: Number(text("originalPrice")),
    salePrice: Number(text("salePrice")),
    quantity: Number(text("quantity")),
    pickupStart: todayAt(text("pickupStart"), now),
    closesAt: todayAt(text("closesAt"), now),
  };
}

function validate(input: ReturnType<typeof toInput>) {
  if (!input.storeName || !input.title) return "매장명과 품목명을 입력해주세요.";
  if (input.salePrice >= input.originalPrice) return "마감가는 원가보다 낮아야 해요.";
  if (Date.parse(input.pickupStart) >= Date.parse(input.closesAt)) {
    return "마감 시각은 픽업 시작보다 늦어야 해요. 자정을 넘기는 시간은 등록할 수 없어요.";
  }
  if (Date.parse(input.closesAt) <= Date.now()) return "마감 시각이 이미 지났어요. 오늘 남은 시간으로 입력해주세요.";
  return null;
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<"input">) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <input className={inputClass} {...props} />
    </label>
  );
}

export function PostForm({
  onPosted,
  store,
}: {
  onPosted: () => Promise<void>;
  store: Store;
}) {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [busy, setBusy] = useState<"photo" | "submit" | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (photo) return () => URL.revokeObjectURL(photo.preview);
  }, [photo]);

  async function handlePhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setBusy("photo");
    try {
      const blob = await resizeImage(file);
      setPhoto({ blob, preview: URL.createObjectURL(blob) });
    } catch {
      setError("이 사진은 열 수 없어요. 다른 사진을 골라주세요.");
    } finally {
      setBusy(null);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const input = toInput(new FormData(form));
    const problem = validate(input);
    setMessage("");
    setError(problem ?? "");
    if (problem) return;

    setBusy("submit");
    try {
      await createDeal(input, photo?.blob ?? null, store.id);
      form.reset();
      setPhoto(null);
      setMessage("등록했어요. 입주민 화면에 바로 보여요.");
      await onPosted();
    } catch (cause) {
      console.error("상품 등록 실패", cause);
      setError("등록하지 못했어요. 로그인 상태와 인터넷 연결을 확인하고 다시 눌러주세요.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <fieldset disabled={busy !== null}>
        <legend className="text-sm font-semibold">사진 1장 (선택)</legend>
        {photo && (
          <img src={photo.preview} alt="등록할 사진 미리보기" className="mt-1 aspect-[4/3] w-full rounded-lg bg-line object-cover" />
        )}
        <div className="mt-2 grid grid-cols-2 gap-3">
          <label className={photoButtonClass}>
            카메라로 촬영
            <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} className="sr-only" />
          </label>
          <label className={photoButtonClass}>
            앨범에서 선택
            <input type="file" accept="image/*" onChange={handlePhoto} className="sr-only" />
          </label>
        </div>
        {photo && (
          <button type="button" onClick={() => setPhoto(null)} className="min-h-11 text-sm text-muted underline">
            사진 빼기
          </button>
        )}
      </fieldset>

      <Field
        key={`name-${store.id}`}
        label="매장명"
        name="storeName"
        required
        maxLength={40}
        defaultValue={store.name}
      />
      <Field
        key={`addr-${store.id}`}
        label="매장 위치 (선택)"
        name="storeAddress"
        placeholder="예: 파라곤센트럴파크 상가 1층"
        maxLength={80}
        defaultValue={store.address ?? ""}
      />
      <Field
        key={`phone-${store.id}`}
        label="사장님 연락처 (선택)"
        name="sellerPhone"
        type="tel"
        placeholder="예: 010-1234-5678"
        maxLength={30}
        defaultValue={store.phone ?? ""}
      />
      <label className="block text-sm font-semibold">
        카테고리
        <select name="category" className={inputClass}>
          {CATEGORIES.map((category) => (
            <option key={category}>{category}</option>
          ))}
        </select>
      </label>
      <Field label="품목명" name="title" required placeholder="예: 오늘 구운 빵 3종 묶음" maxLength={40} />
      <label className="block text-sm font-semibold">
        설명 (선택)
        <textarea name="description" rows={3} maxLength={200} className={inputClass} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Field label="원가 (원)" name="originalPrice" type="number" required inputMode="numeric" min={1} max={10_000_000} />
        <Field label="마감가 (원)" name="salePrice" type="number" required inputMode="numeric" min={1} max={10_000_000} />
      </div>
      <Field label="수량 (개)" name="quantity" type="number" required inputMode="numeric" min={1} max={9999} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="오늘 픽업 시작" name="pickupStart" type="time" required defaultValue="19:00" />
        <Field label="오늘 마감" name="closesAt" type="time" required defaultValue="21:00" />
      </div>

      {error && (
        <p role="alert" className="text-sm font-semibold text-urgent">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy !== null}
        className="min-h-12 w-full rounded-lg bg-brand font-semibold text-white active:opacity-80 disabled:opacity-50"
      >
        {busy === "submit" ? "올리는 중…" : busy === "photo" ? "사진 준비 중…" : "등록하기"}
      </button>
      <p role="status" className="text-sm font-semibold text-brand">
        {message}
      </p>
    </form>
  );
}
