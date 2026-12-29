"use client";

import { useEffect, useState } from "react";
import { CATEGORIES, formatTime, todayAt, type Deal } from "@/lib/deals";
import { createDeal, QuantityChangedError, updateDeal, type Store } from "@/lib/deals-api";
import { resizeImage } from "@/lib/resize-image";

const inputClass = "mt-1 block min-h-12 w-full rounded-lg border border-line bg-white px-3 py-2 text-base font-normal";
const photoButtonClass =
  "flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-line bg-white text-sm font-semibold focus-within:outline-2 focus-within:outline-brand active:bg-brand-soft";

type Photo = { blob: Blob; preview: string };

/** 수정할 때는 상품의 원래 날짜를 유지하고 시각만 바꾼다. */
function toInput(form: FormData, deal?: Deal) {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const day = deal ? Date.parse(deal.pickupStart) : Date.now();
  return {
    category: text("category"),
    title: text("title"),
    description: text("description"),
    originalPrice: Number(text("originalPrice")),
    salePrice: Number(text("salePrice")),
    quantity: Number(text("quantity")),
    pickupStart: todayAt(text("pickupStart"), day),
    closesAt: todayAt(text("closesAt"), day),
  };
}

function validate(input: ReturnType<typeof toInput>, deal?: Deal) {
  if (!input.title) return "품목명을 입력해주세요.";
  if (input.salePrice >= input.originalPrice) return "마감가는 원가보다 낮아야 해요.";
  if (Date.parse(input.pickupStart) >= Date.parse(input.closesAt)) {
    return "마감 시각은 픽업 시작보다 늦어야 해요. 자정을 넘기는 시간은 등록할 수 없어요.";
  }
  // 이미 마감됐거나 마감 시각을 건드리지 않은 수정은 지난 시각이어도 저장할 수 있다.
  const keepsClosing = deal && (deal.isClosed || Date.parse(deal.closesAt) === Date.parse(input.closesAt));
  if (!keepsClosing && Date.parse(input.closesAt) <= Date.now()) return "마감 시각이 이미 지났어요. 오늘 남은 시간으로 입력해주세요.";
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

type Props = { store: Store } & (
  | { deal?: undefined; onPosted: () => Promise<void> }
  | { deal: Deal; onUpdated: (deal: Deal) => void; onCancel: () => void }
);

/** 상품 등록과 수정에 함께 쓴다. deal이 있으면 수정이다. */
export function PostForm(props: Props) {
  const { store } = props;
  // 목록이 새로고침돼도 수정을 시작한 시점의 값을 기준으로 비교한다.
  const [deal] = useState(props.deal);
  const [baseQuantity, setBaseQuantity] = useState(deal?.quantity ?? 0);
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
    const input = toInput(new FormData(form), deal);
    const problem = validate(input, deal);
    setMessage("");
    setError(problem ?? "");
    if (problem) return;

    setBusy("submit");
    try {
      if (props.deal) {
        props.onUpdated(await updateDeal(props.deal.id, input, photo?.blob ?? null, store, baseQuantity));
        return;
      }
      await createDeal(input, photo?.blob ?? null, store);
      form.reset();
      setPhoto(null);
      setMessage("등록했어요. 입주민 화면에 바로 보여요.");
      await props.onPosted();
    } catch (cause) {
      if (cause instanceof QuantityChangedError) {
        setBaseQuantity(cause.quantity);
        setError(
          `수정하는 동안 픽업 신청이 들어와 남은 수량이 ${cause.quantity}개로 바뀌었어요. 수량을 확인하고 다시 저장해주세요.`,
        );
        return;
      }
      console.error(deal ? "상품 수정 실패" : "상품 등록 실패", cause);
      setError(deal ? "수정하지 못했어요. 로그인 상태와 인터넷 연결을 확인하고 다시 눌러주세요." : "등록하지 못했어요. 로그인 상태와 인터넷 연결을 확인하고 다시 눌러주세요.");
    } finally {
      setBusy(null);
    }
  }

  const preview = photo?.preview ?? deal?.imageUrl;
  const categories: string[] = [...CATEGORIES];
  if (deal && !categories.includes(deal.category)) categories.unshift(deal.category);

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <fieldset disabled={busy !== null}>
        <legend className="text-sm font-semibold">사진 1장 (선택)</legend>
        {preview && (
          <img
            src={preview}
            alt={photo ? "등록할 사진 미리보기" : "현재 등록된 사진"}
            className="mt-1 aspect-[4/3] w-full rounded-lg bg-line object-cover"
          />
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
            {deal ? "새 사진 취소" : "사진 빼기"}
          </button>
        )}
      </fieldset>

      <label className="block text-sm font-semibold">
        카테고리
        <select name="category" defaultValue={deal?.category} className={inputClass}>
          {categories.map((category) => (
            <option key={category}>{category}</option>
          ))}
        </select>
      </label>
      <Field label="품목명" name="title" required placeholder="예: 오늘 구운 빵 3종 묶음" maxLength={40} defaultValue={deal?.title} />
      <label className="block text-sm font-semibold">
        설명 (선택)
        <textarea name="description" rows={3} maxLength={200} defaultValue={deal?.description} className={inputClass} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Field label="원가 (원)" name="originalPrice" type="number" defaultValue={deal?.originalPrice} required inputMode="numeric" min={1} max={10_000_000} />
        <Field label="마감가 (원)" name="salePrice" type="number" defaultValue={deal?.salePrice} required inputMode="numeric" min={1} max={10_000_000} />
      </div>
      <Field label={deal ? "남은 수량 (개)" : "수량 (개)"} name="quantity" type="number" defaultValue={deal?.quantity} required inputMode="numeric" min={1} max={9999} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={deal ? "픽업 시작" : "오늘 픽업 시작"} name="pickupStart" type="time" required defaultValue={deal ? formatTime(deal.pickupStart) : "19:00"} />
        <Field label={deal ? "마감" : "오늘 마감"} name="closesAt" type="time" required defaultValue={deal ? formatTime(deal.closesAt) : "21:00"} />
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
        {busy === "submit" ? (deal ? "저장 중…" : "올리는 중…") : busy === "photo" ? "사진 준비 중…" : deal ? "수정 저장" : "등록하기"}
      </button>
      {props.deal ? (
        <button
          type="button"
          disabled={busy !== null}
          onClick={props.onCancel}
          className="min-h-12 w-full rounded-lg border border-line font-semibold active:bg-paper disabled:opacity-50"
        >
          취소
        </button>
      ) : (
        <p role="status" className="text-sm font-semibold text-brand">
          {message}
        </p>
      )}
    </form>
  );
}
