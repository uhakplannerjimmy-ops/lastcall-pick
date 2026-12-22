"use client";

import { useRef, useState } from "react";
import { AREAS, CATEGORIES, toMinutes, type Deal } from "@/lib/deals";

const inputClass = "mt-1 block min-h-12 w-full rounded-lg border border-line bg-white px-3 py-2 text-base";

/** 같은 매장·상품이면 항상 같은 id가 나오도록 입력값에서 만든다. */
function makeId(category: Deal["category"], seed: string) {
  const prefix = { 카페: "cafe", 베이커리: "bakery", 반찬: "banchan" }[category];
  let hash = 5381;
  for (const char of seed) hash = ((hash * 33) ^ char.codePointAt(0)!) >>> 0;
  return `${prefix}-${hash.toString(36)}`;
}

function toDeal(form: FormData): Deal {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const category = text("category") as Deal["category"];
  const area = text("area") as Deal["area"];
  const phone = text("phone");
  return {
    id: makeId(category, [area, text("storeName"), text("title")].join("|")),
    storeName: text("storeName"),
    category,
    area,
    title: text("title"),
    description: text("description"),
    originalPrice: Number(text("originalPrice")),
    salePrice: Number(text("salePrice")),
    quantity: Number(text("quantity")),
    pickupStart: text("pickupStart"),
    closesAt: text("closesAt"),
    address: text("address"),
    mapQuery: text("address"),
    ...(phone && { phone }),
  };
}

function validate(deal: Deal) {
  if (![deal.storeName, deal.title, deal.description, deal.address].every(Boolean)) {
    return "공백만 입력된 항목이 있어요. 내용을 채워주세요.";
  }
  if (deal.salePrice >= deal.originalPrice) return "할인가는 정가보다 낮아야 해요.";
  if (toMinutes(deal.pickupStart) >= toMinutes(deal.closesAt)) {
    return "마감 시간은 픽업 시작보다 늦어야 해요. 자정을 넘기는 시간은 아직 등록할 수 없어요.";
  }
  return null;
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<"input">) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <input required className={inputClass} {...props} />
    </label>
  );
}

function Select({ label, name, options }: { label: string; name: string; options: readonly string[] }) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <select name={name} className={inputClass}>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}

export function PartnerForm() {
  const [json, setJson] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const output = useRef<HTMLTextAreaElement>(null);

  function reset() {
    setJson("");
    setError("");
    setMessage("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    reset();
    const deal = toDeal(new FormData(event.currentTarget));
    const problem = validate(deal);
    if (problem) {
      setError(problem);
      return;
    }

    const text = JSON.stringify(deal, null, 2);
    setJson(text);
    try {
      await navigator.clipboard.writeText(text);
      setMessage("JSON을 복사했어요. 운영자에게 붙여넣어 보내주세요.");
    } catch {
      // http 접속이나 인앱 브라우저에서는 클립보드가 막힐 수 있다.
      setMessage("자동 복사가 막혀 있어요. 아래 내용을 길게 눌러 직접 복사해주세요.");
      requestAnimationFrame(() => output.current?.select());
    }
  }

  return (
    <form onSubmit={handleSubmit} onChange={reset} className="space-y-4">
      <Field label="매장 이름" name="storeName" maxLength={40} />
      <div className="grid grid-cols-2 gap-3">
        <Select label="업종" name="category" options={CATEGORIES} />
        <Select label="지역" name="area" options={AREAS} />
      </div>
      <Field label="매장 주소" name="address" placeholder="예: 인천 계양구 ○○로 00" maxLength={100} />
      <Field label="전화번호 (선택)" name="phone" type="tel" pattern="[0-9\-]{8,14}" title="숫자와 하이픈(-)만 입력해주세요" required={false} />
      <Field label="상품명" name="title" placeholder="예: 오늘 구운 빵 3종 묶음" maxLength={40} />
      <label className="block text-sm font-semibold">
        상품 설명
        <textarea required name="description" rows={3} maxLength={200} className={inputClass} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Field label="정가 (원)" name="originalPrice" type="number" inputMode="numeric" min={1} />
        <Field label="할인가 (원)" name="salePrice" type="number" inputMode="numeric" min={1} />
      </div>
      <Field label="준비 수량 (개)" name="quantity" type="number" inputMode="numeric" min={1} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="픽업 시작" name="pickupStart" type="time" defaultValue="19:00" />
        <Field label="마감" name="closesAt" type="time" defaultValue="21:00" />
      </div>

      {error && (
        <p role="alert" className="text-sm font-semibold text-urgent">
          {error}
        </p>
      )}
      <button type="submit" className="min-h-12 w-full rounded-lg bg-brand font-semibold text-white active:opacity-80">
        JSON 복사하기
      </button>
      <p role="status" className="text-sm font-semibold text-brand">
        {message}
      </p>
      {json && (
        <textarea
          ref={output}
          readOnly
          aria-label="등록용 JSON"
          value={json}
          rows={16}
          className="block w-full rounded-lg border border-line bg-white p-3 font-mono text-xs leading-relaxed"
        />
      )}
    </form>
  );
}
