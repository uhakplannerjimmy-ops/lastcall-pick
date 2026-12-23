import type { Metadata } from "next";
import { PostBoard } from "@/components/post-board";

export const metadata: Metadata = {
  title: "마감 상품 등록",
  description: "사장님이 직접 마감 할인 상품과 사진을 올리는 페이지예요.",
  robots: { index: false },
};

export default function PostPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">마감 상품 등록</h1>
        <p className="mt-1 text-sm text-muted">올리면 바로 입주민 화면에 보여요. 결제는 매장에서 받아주세요.</p>
      </div>
      <PostBoard />
    </div>
  );
}
