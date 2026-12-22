import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-xl font-bold">찾는 페이지가 없어요</h1>
      <p className="mt-2 text-sm text-muted">상품이 내려갔거나 주소가 바뀌었을 수 있어요.</p>
      <Link href="/" className="mt-6 inline-flex min-h-12 items-center rounded-lg bg-brand px-5 font-semibold text-white">
        마감 할인 보기
      </Link>
    </div>
  );
}
