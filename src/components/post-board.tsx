"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Deal } from "@/lib/deals";
import { fetchMyStore, fetchRecentDeals, type Store } from "@/lib/deals-api";
import { hasMapKey } from "@/lib/kakao";
import { toCoords } from "@/lib/store-location";
import { supabase } from "@/lib/supabase";
import { PostForm } from "./post-form";
import { PostedDeals } from "./posted-deals";
import { StoreForm } from "./store-form";

/**
 * 물품 등록 전에 가게 정보를 먼저 받아야 하는지.
 * 지도 키가 없으면 좌표를 만들 수 없으므로 주소만 확인한다.
 */
function needsOnboarding(store: Store | null) {
  if (!store?.name.trim() || !store.address?.trim()) return true;
  return hasMapKey && !toCoords(store.lat, store.lng);
}

export function PostBoard() {
  const [authLoading, setAuthLoading] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [store, setStore] = useState<Store | null>(null);

  // 로그인 / 회원가입 / 비밀번호 찾기 폼 상태
  const [mode, setMode] = useState<"login" | "signup" | "forgot" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // 조회가 끝나기 전이나 실패했을 때 "가게 없음"으로 오해하지 않도록 상태를 따로 둔다.
  const [storeStatus, setStoreStatus] = useState<"loading" | "ready" | "error">("loading");
  const [editingStore, setEditingStore] = useState(false);
  // 좌표를 찾지 못한 채 저장한 경우, 이번 접속에서는 물품 등록을 막지 않는다.
  const [coordsSkipped, setCoordsSkipped] = useState(false);
  // 로그아웃·계정 전환 뒤 늦게 도착한 이전 조회 결과를 버린다.
  const loadId = useRef(0);

  // 내 가게 상품 목록
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [failed, setFailed] = useState(false);

  const loadStoreAndDeals = useCallback(async () => {
    const id = ++loadId.current;
    let myStore: Store | null;
    try {
      myStore = await fetchMyStore();
    } catch (error) {
      console.error("가게 조회 실패", error);
      // 이미 화면이 떠 있으면(탭 복귀 등) 입력 중인 내용을 유지한다.
      if (id === loadId.current) setStoreStatus((prev) => (prev === "ready" ? prev : "error"));
      return;
    }
    if (id !== loadId.current) return;
    setStore(myStore);
    setStoreStatus("ready");
    if (!myStore) {
      setDeals([]);
      return;
    }
    try {
      const rows = await fetchRecentDeals(myStore.id);
      if (id !== loadId.current) return;
      setDeals(rows);
      setFailed(false);
    } catch (error) {
      console.error("등록 목록 조회 실패", error);
      if (id === loadId.current) setFailed(true);
    }
  }, []);

  const loadDealsOnly = useCallback(async () => {
    if (!store) return;
    try {
      setDeals(await fetchRecentDeals(store.id));
      setFailed(false);
    } catch (error) {
      console.error("등록 목록 조회 실패", error);
      setFailed(true);
    }
  }, [store]);

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;

    const init = async () => {
      const {
        data: { session },
      } = await client.auth.getSession();
      if (!mounted) return;
      if (session?.user) {
        setUserEmail(session.user.email ?? "로그인됨");
        await loadStoreAndDeals();
      }
      setAuthLoading(false);
    };

    void init();

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === "PASSWORD_RECOVERY") {
        setMode("reset");
        setAuthMsg(null);
      }
      if (session?.user) {
        setUserEmail(session.user.email ?? "로그인됨");
        if (event !== "PASSWORD_RECOVERY") {
          void loadStoreAndDeals();
        }
      } else {
        setUserEmail(null);
        loadId.current += 1;
        setStore(null);
        setStoreStatus("loading");
        setEditingStore(false);
        setCoordsSkipped(false);
        setDeals(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadStoreAndDeals]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthMsg(null);
    setAuthSubmitting(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          // 메일의 인증 버튼을 누르면 고객 화면이 아니라 사장님 화면으로 돌아온다.
          options: { emailRedirectTo: `${window.location.origin}/post` },
        });
        if (error) throw error;
        setAuthMsg("가입이 완료되었습니다! 이메일 인증 링크를 확인한 뒤 로그인해 주세요.");
        setMode("login");
      } else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/post`,
        });
        if (error) throw error;
        setAuthMsg("비밀번호 재설정 메일을 보냈어요. 메일함의 링크를 눌러 주세요.");
      }
    } catch (error) {
      setAuthMsg(error instanceof Error ? error.message : "인증 중 오류가 발생했어요.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthMsg(null);
    setAuthSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword("");
      setMode("login");
      await loadStoreAndDeals();
    } catch (error) {
      setAuthMsg(error instanceof Error ? error.message : "비밀번호 변경에 실패했어요.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  };

  const handleStoreSaved = async (saved: Store) => {
    loadId.current += 1;
    setStore(saved);
    setStoreStatus("ready");
    setCoordsSkipped(!toCoords(saved.lat, saved.lng));
    setEditingStore(false);
    try {
      setDeals(await fetchRecentDeals(saved.id));
      setFailed(false);
    } catch (error) {
      console.error("등록 목록 조회 실패", error);
      setFailed(true);
    }
  };

  if (authLoading) {
    return <p className="text-sm text-muted">로그인 상태 확인 중…</p>;
  }

  // 0) 메일의 재설정 링크를 타고 들어왔을 때: 새 비밀번호 설정 화면
  if (mode === "reset") {
    return (
      <div className="rounded-xl border border-line bg-surface p-5 shadow-sm">
        <h2 className="text-lg font-bold">새 비밀번호 설정</h2>
        <p className="mt-1 text-sm text-muted">앞으로 로그인에 사용할 새 비밀번호를 입력해 주세요.</p>
        <form onSubmit={handleUpdatePassword} className="mt-4 space-y-3">
          <div>
            <label className="block text-sm font-medium">새 비밀번호</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="6자리 이상 입력"
              className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm"
            />
          </div>
          {authMsg && <p className="text-sm text-urgent">{authMsg}</p>}
          <button
            type="submit"
            disabled={authSubmitting}
            className="min-h-11 w-full rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {authSubmitting ? "변경 중…" : "비밀번호 변경하기"}
          </button>
        </form>
      </div>
    );
  }

  // 1) 로그인 전 화면 (로그인 / 회원가입 / 비밀번호 찾기)
  if (!userEmail) {
    return (
      <div className="rounded-xl border border-line bg-surface p-5 shadow-sm">
        <h2 className="text-lg font-bold">
          {mode === "login"
            ? "사장님 로그인"
            : mode === "signup"
              ? "사장님 회원가입"
              : "비밀번호 찾기"}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {mode === "forgot"
            ? "가입한 이메일을 입력하시면 비밀번호 재설정 링크를 보내드려요."
            : "한 번 로그인하면 로그아웃하기 전까지 계속 유지돼요."}
        </p>

        <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3">
          <div>
            <label className="block text-sm font-medium">이메일</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@example.com"
              className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm"
            />
          </div>
          {mode !== "forgot" && (
            <div>
              <label className="block text-sm font-medium">비밀번호</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="6자리 이상 입력"
                className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm"
              />
            </div>
          )}

          {authMsg && <p className="text-sm text-urgent">{authMsg}</p>}

          <button
            type="submit"
            disabled={authSubmitting}
            className="min-h-11 w-full rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {authSubmitting
              ? "처리 중…"
              : mode === "login"
                ? "로그인"
                : mode === "signup"
                  ? "회원가입"
                  : "재설정 메일 보내기"}
          </button>
        </form>

        <div className="mt-3 flex flex-col gap-2 text-center text-sm">
          {mode === "login" && (
            <>
              <button
                type="button"
                onClick={() => {
                  setAuthMsg(null);
                  setMode("signup");
                }}
                className="font-medium text-brand underline"
              >
                처음 오셨나요? 사장님 회원가입
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMsg(null);
                  setMode("forgot");
                }}
                className="text-xs text-muted underline"
              >
                비밀번호를 잊으셨나요?
              </button>
            </>
          )}
          {mode !== "login" && (
            <button
              type="button"
              onClick={() => {
                setAuthMsg(null);
                setMode("login");
              }}
              className="font-medium text-brand underline"
            >
              로그인 화면으로 돌아가기
            </button>
          )}
        </div>
      </div>
    );
  }

  // 2) 가게 정보 확인 중 / 확인 실패
  if (storeStatus !== "ready") {
    return (
      <div className="space-y-2 text-sm">
        {storeStatus === "loading" ? (
          <p className="text-muted">가게 정보 확인 중…</p>
        ) : (
          <div role="alert">
            <p className="text-urgent">가게 정보를 불러오지 못했어요.</p>
            <button
              type="button"
              onClick={() => {
                setStoreStatus("loading");
                void loadStoreAndDeals();
              }}
              className="min-h-11 font-semibold text-brand underline"
            >
              다시 불러오기
            </button>
          </div>
        )}
        <button type="button" onClick={handleLogout} className="min-h-11 text-xs text-muted underline">
          로그아웃
        </button>
      </div>
    );
  }

  // 3) 온보딩: 가게 정보나 위치가 없으면 먼저 받는다.
  if (!store || (needsOnboarding(store) && !coordsSkipped)) {
    return (
      <section className="rounded-xl border border-line bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{store ? "가게 위치 확인" : "내 가게 등록"}</h2>
          <button type="button" onClick={handleLogout} className="min-h-11 text-xs text-muted underline">
            로그아웃
          </button>
        </div>
        <p className="mt-1 text-sm text-muted">
          {store
            ? "손님에게 정확한 위치를 안내할 수 있게 주소를 확인하고 저장해 주세요."
            : "처음 한 번만 입력하면 돼요. 저장하면 바로 물품을 등록할 수 있어요."}
        </p>
        <StoreForm key={store?.id ?? "new"} store={store} onSaved={handleStoreSaved} />
      </section>
    );
  }

  // 4) 물품 등록·마감 관리. 가게 정보 수정은 별도 화면으로 연다.
  return (
    <>
      {editingStore && (
        <section className="rounded-xl border border-line bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">가게 정보 수정</h2>
            <button
              type="button"
              onClick={() => setEditingStore(false)}
              className="min-h-11 text-sm text-muted underline"
            >
              취소
            </button>
          </div>
          <p className="mt-1 text-sm text-muted">새로 올리는 상품부터 적용돼요. 이미 올린 상품은 바뀌지 않아요.</p>
          <StoreForm store={store} onSaved={handleStoreSaved} />
        </section>
      )}

      {/* 작성 중인 물품 내용이 사라지지 않도록 숨기기만 한다. */}
      <div hidden={editingStore} className="space-y-10">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-2 text-sm">
          <p className="min-w-0 font-bold">{store.name}</p>
          <div className="flex shrink-0 gap-4">
            <button
              type="button"
              onClick={() => setEditingStore(true)}
              className="min-h-11 font-semibold text-brand underline"
            >
              가게 정보 수정
            </button>
            <button type="button" onClick={handleLogout} className="min-h-11 text-muted underline">
              로그아웃
            </button>
          </div>
        </div>

        <PostForm onPosted={loadDealsOnly} store={store} />

        <section>
          <h2 className="text-xl font-bold">등록된 상품</h2>
          {failed && (
            <div role="alert" className="mt-3 text-sm">
              <p className="text-urgent">목록을 불러오지 못했어요.</p>
              <button type="button" onClick={loadDealsOnly} className="min-h-11 font-semibold text-brand underline">
                다시 불러오기
              </button>
            </div>
          )}
          {!deals && !failed && <p className="mt-3 text-sm text-muted">불러오는 중…</p>}
          {deals && (
            <PostedDeals
              deals={deals}
              store={store}
              onClosed={loadDealsOnly}
              onDeleted={(id) => setDeals((prev) => prev?.filter((deal) => deal.id !== id) ?? prev)}
              onUpdated={(updated) =>
                setDeals((prev) => prev?.map((deal) => (deal.id === updated.id ? updated : deal)) ?? prev)
              }
            />
          )}
        </section>
      </div>
    </>
  );
}
