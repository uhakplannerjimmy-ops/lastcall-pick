import type { Metadata } from "next";
import { PartnerForm } from "@/components/partner-form";

export const metadata: Metadata = {
  title: "매장 등록",
  description: "마감 할인 정보를 입력하고 등록용 JSON을 복사하세요.",
};

export default function PartnerPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">마감 할인 등록 양식</h1>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          내용을 채우고 JSON을 복사해 운영자에게 보내주세요. 이 화면에서 자동으로 전송되거나 저장되지는 않아요.
        </p>
      </div>
      <PartnerForm />
    </div>
  );
}
