"use client";

import { useCallback, useEffect, useState } from "react";
import type { Deal } from "@/lib/deals";
import { createMyStore, fetchMyStore, fetchRecentDeals, type Store } from "@/lib/deals-api";
import { supabase } from "@/lib/supabase";
import { PostForm } from "./post-form";
import { PostedDeals } from "./posted-deals";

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

  // 최초 1회 가게 등록 폼 상태
  const [storeName, setStoreName] = useState("");
  const [storeAddress, setStoreAddress] = useState("");
  const [storePhone, setStorePhone] = useState("");
  const [storeMsg, setStoreMsg] = useState<string | null>(null);
  const [storeSubmitting, setStoreSubmitting] = useState(false);

  // 내 가게 상품 목록
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [failed, setFailed] = useState(false);

  const loadStoreAndDeals = useCallback(async () => {
    try {
      const myStore = await fetchMyStore();
      setStore(myStore);
      if (myStore) {
        setDeals(await fetchRecentDeals(myStore.id));
        setFailed(false);
      } else {
        setDeals([]);
      }
    } catch (error) {
      console.error("가게/목록 조회 실패", error);
      setFailed(true);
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
        setStore(null);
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
        const { error } = await supabase.auth.signUp({ email, password });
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

  const handleCreateStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName.trim()) {
      setStoreMsg("가게 이름을 입력해 주세요.");
      return;
    }
    setStoreMsg(null);
    setStoreSubmitting(true);
    try {
      const created = await createMyStore({
        name: storeName,
        address: storeAddress,
        phone: storePhone,
      });
      setStore(created);
      setDeals(await fetchRecentDeals(created.id));
    } catch (error) {
      setStoreMsg(error instanceof Error ? error.message : "가게 등록에 실패했어요.");
    } finally {
      setStoreSubmitting(false);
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

  // 2) 로그인 후 아직 가게를 등록하지 않은 화면
  if (!store) {
    return (
      <div className="rounded-xl border border-line bg-surface p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">내 가게 등록 (최초 1회)</h2>
          <button type="button" onClick={handleLogout} className="text-xs text-muted underline">
            로그아웃
          </button>
        </div>
        <p className="mt-1 text-sm text-muted">
          {userEmail} 계정으로 등록할 가게 정보를 입력해 주세요.
        </p>

        <form onSubmit={handleCreateStore} className="mt-4 space-y-3">
          <div>
            <label className="block text-sm font-medium">가게 이름 *</label>
            <input
              type="text"
              required
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="예: 우리 동네 빵집"
              className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium">가게 주소</label>
            <input
              type="text"
              value={storeAddress}
              onChange={(e) => setStoreAddress(e.target.value)}
              placeholder="예: 인천 서구 아라동 ..."
              className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium">연락처</label>
            <input
              type="tel"
              value={storePhone}
              onChange={(e) => setStorePhone(e.target.value)}
              placeholder="예: 032-000-0000"
              className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm"
            />
          </div>

          {storeMsg && <p className="text-sm text-urgent">{storeMsg}</p>}

          <button
            type="submit"
            disabled={storeSubmitting}
            className="min-h-11 w-full rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {storeSubmitting ? "등록 중…" : "내 가게 등록하기"}
          </button>
        </form>
      </div>
    );
  }

  // 3) 로그인 + 가게 등록 완료 화면 (본인 가게 전용)
  return (
    <div className="space-y-10">
      <div className="flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-3 text-sm">
        <div>
          <span className="font-bold">{store.name}</span>
          <span className="ml-2 text-xs text-muted">{userEmail}</span>
        </div>
        <button type="button" onClick={handleLogout} className="text-xs font-medium text-muted underline">
          로그아웃
        </button>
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
        {deals && <PostedDeals deals={deals} storeId={store.id} onClosed={loadDealsOnly} />}
      </section>
    </div>
  );
}
