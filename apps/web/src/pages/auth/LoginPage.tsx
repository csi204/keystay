import React, { useState } from 'react';
import { Logo } from '@/components/common/Logo';
import { Eye, EyeOff, AlertCircle, ShieldCheck, ConciergeBell, Sparkles } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

import { apiUrl, setAuthSession } from '@/lib/api';

const IS_DEMO = import.meta.env.VITE_DEMO_MODE === 'true';

export interface AuthUser {
  id: string;
  email: string;
  role: 'owner' | 'front_desk' | 'housekeeping';
  firstName?: string;
  lastName?: string;
}

interface LoginPageProps {
  initialFailed?: boolean;
}

export const LoginPage: React.FC<LoginPageProps> = ({ initialFailed = false }) => {
  const navigate = useNavigate();
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [rememberMe, setRememberMe] = useState<boolean>(true);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialFailed ? 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' : null
  );

  // เชื่อมต่อ API Gateway จริง: POST /api/auth/login
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // ตรวจสอบข้อมูลก่อนส่ง เพื่อป้องกัน Browser Tooltip ป็อปอัปขัดจังหวะ
    if (!email.trim() || !password) {
      setErrorMessage('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      let data: any = null;
      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        try {
          data = await response.json();
        } catch {
          data = null;
        }
      }

      const accessToken =
        data?.data?.tokens?.accessToken ||
        data?.tokens?.accessToken ||
        data?.token ||
        data?.accessToken;
      const userObj = data?.data?.user || data?.user || { email, role: 'front_desk' };

      if (response.ok && accessToken) {
        setAuthSession(accessToken, userObj, userObj.role || 'front_desk');
        const r = userObj.role || 'front_desk';
        navigate(
          r === 'owner'
            ? '/admin/dashboard'
            : r === 'front_desk'
            ? '/front-desk/room-matrix'
            : r === 'housekeeping'
            ? '/housekeeping'
            : '/'
        );
        return;
      }

      if (!response.ok && (response.status === 400 || response.status === 401)) {
        setErrorMessage(data?.message || data?.error || 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
        setIsLoading(false);
        return;
      }

      // If gateway returned 500 or offline, throw to fallback
      throw new Error('Gateway offline');
    } catch {
      // Dev local fallback (เมื่อไม่ได้รัน Cloudflare Worker Backend แยก)
      if (password === 'Keystay@2026' || password === 'password123') {
        const inferredRole = email.includes('owner')
          ? 'owner'
          : email.includes('front_desk')
          ? 'front_desk'
          : email.includes('housekeep')
          ? 'housekeeping'
          : 'front_desk';
        const fallbackUser = { email: email.trim(), role: inferredRole, firstName: 'ผู้ใช้งาน', lastName: 'ทดสอบ' };
        setAuthSession('dev-jwt-token-fallback', fallbackUser, inferredRole);
        navigate(
          inferredRole === 'owner'
            ? '/admin/dashboard'
            : inferredRole === 'front_desk'
            ? '/front-desk/room-matrix'
            : '/'
        );
      } else {
        setErrorMessage('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
      }
    } finally {
      setIsLoading(false);
    }
  };

  // =========================================================================
  // FAST LOGIN HELPER (DEMO ACCOUNTS) — คลิกเพื่อเข้าสู่ระบบตาม Role ทันที
  // =========================================================================
  const handleFastLogin = async (
    targetRole: 'owner' | 'front_desk' | 'housekeeping',
    demoEmail: string
  ) => {
    setEmail(demoEmail);
    setPassword('Keystay@2026');
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: demoEmail, password: 'Keystay@2026' }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        console.warn('[Login Debug] Gateway responded with error:', response.status, data);
      }

      const accessToken =
        data?.data?.tokens?.accessToken ||
        data?.tokens?.accessToken ||
        data?.token ||
        data?.accessToken;
      const userObj = data?.data?.user || data?.user || { email: demoEmail, role: targetRole };

      if (response.ok && accessToken) {
        setAuthSession(accessToken, userObj, targetRole);
        const dest =
          targetRole === 'owner'
            ? '/admin/dashboard'
            : targetRole === 'front_desk'
            ? '/front-desk/room-matrix'
            : targetRole === 'housekeeping'
            ? '/housekeeping'
            : '/';
        navigate(dest);
        return;
      }
    } catch {
      // Gateway offline fallback
    }

    // Direct Login fallback
    const fallbackUser = {
      email: demoEmail,
      firstName: targetRole === 'owner' ? 'เขต' : targetRole === 'front_desk' ? 'สมศรี' : 'สมหวัง',
      lastName: targetRole === 'owner' ? 'โสภณ (เจ้าของ)' : targetRole === 'front_desk' ? 'ใจบริการ' : 'งานสะอาด',
      role: targetRole,
    };
    setAuthSession('dev-jwt-token-fallback', fallbackUser, targetRole);
    const dest =
      targetRole === 'owner'
        ? '/admin/dashboard'
        : targetRole === 'front_desk'
        ? '/front-desk/room-matrix'
        : targetRole === 'housekeeping'
        ? '/housekeeping'
        : '/';
    navigate(dest);
  };

  const isFailed = Boolean(errorMessage);

  return (
    <div className="min-h-screen flex flex-col justify-center items-center bg-[#F8FAFC] p-4 font-sans text-slate-900">
      {/* Top Header Logo (ตรงตาม Figma) */}
      <div className="flex flex-col items-center mb-6">
        <div className="flex items-center gap-2 mb-1">
          <Logo size="md" />
        </div>
        <span className="text-[10px] tracking-widest text-slate-400 uppercase font-semibold">
          ENTERPRISE HOSPITALITY SYSTEM
        </span>
      </div>

      {/* Main Login Card */}
      <div className="w-full max-w-[380px] bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(0,0,0,0.06)] p-6 sm:p-7">
        <div className="text-center mb-5">
          <h1 className="text-lg font-bold tracking-tight text-slate-900">
            เข้าสู่ระบบ
            {IS_DEMO && (
              <span className="ml-2 inline-block align-middle px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                DEMO
              </span>
            )}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {IS_DEMO
              ? 'โหมดเดโม — ฐานข้อมูลแยกสำหรับทดลองใช้งานทุกบทบาท'
              : 'ระบบจัดการโรงแรม (ENTERPRISE)'}
          </p>
        </div>

        <form noValidate onSubmit={handleLogin} className="space-y-4">
          {/* Email / Username Field */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              ชื่อผู้ใช้หรืออีเมล
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setErrorMessage(null); }}
              placeholder="owner@keystay.com"
              className={`w-full h-9 px-3 text-xs rounded-md bg-white border transition-colors outline-none focus:ring-1 ${
                isFailed
                  ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20 text-red-950'
                  : 'border-slate-200 focus:border-slate-900 focus:ring-slate-900/20 text-slate-900'
              }`}
            />
          </div>

          {/* Password Field */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">รหัสผ่าน</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => { setPassword(e.target.value); setErrorMessage(null); }}
                placeholder="กรอกรหัสผ่านของคุณ"
                required
                className={`w-full h-9 pl-3 pr-9 text-xs rounded-md bg-white border transition-colors outline-none focus:ring-1 ${
                  isFailed
                    ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20 text-red-950'
                    : 'border-slate-200 focus:border-slate-900 focus:ring-slate-900/20 text-slate-900'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* Error Message Alert (ตรงตาม Figma แสดงใต้ช่องรหัส) */}
            {isFailed && (
              <div className="flex items-center gap-1.5 mt-2 px-2.5 py-1.5 text-xs text-red-600 bg-red-50/70 border border-red-200/80 rounded-md font-medium">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-500" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>

          {/* Row: จดจำฉัน (ซ้าย) & ลืมรหัสผ่าน? (ขวา) อยู่ใต้ input รหัสผ่าน */}
          <div className="flex items-center justify-between pt-0.5">
            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-600 select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900 accent-slate-900 cursor-pointer"
              />
              <span>จำฉันไว้ในระบบ</span>
            </label>
            <Link
              to="/forgot-password"
              className="text-xs text-slate-500 hover:text-slate-900 hover:underline"
            >
              ลืมรหัสผ่าน?
            </Link>
          </div>

          {/* Submit Button (สีดำสนิทตาม Figma ไม่มีลูกศร) */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full h-9 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white rounded-md text-xs font-medium transition-colors shadow-sm"
          >
            {isLoading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
          </button>
        </form>

        {/* =========================================================================
            FAST LOGIN (DEMO ACCOUNTS) — แสดงเฉพาะเมื่อ VITE_DEMO_MODE=true
            ========================================================================= */}
        {IS_DEMO && (
        <div data-tour="fast-login" className="mt-5 pt-4 border-t border-slate-100">
          <div className="flex items-center justify-between text-[10px] text-slate-400 font-semibold uppercase tracking-wider mb-2">
            <span>FAST LOGIN (DEMO ACCOUNTS)</span>
            <span className="font-mono text-[9px] text-amber-600">DEMO MODE</span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-[11px]">
            <button
              type="button"
              data-tour-role="owner"
              disabled={isLoading}
              onClick={() => handleFastLogin('owner', 'owner@keystay.com')}
              className="group px-1.5 py-2 rounded-md border border-slate-200 hover:border-slate-300 bg-slate-50/50 hover:bg-white text-left transition-all cursor-pointer hover:shadow-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
            >
              <div className="flex items-center gap-1.5 mb-0.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-slate-600 group-hover:text-slate-900 transition-colors" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-semibold text-xs text-slate-900">Owner</span>
              </div>
              <div className="text-[10px] text-slate-500 font-mono truncate">owner@keystay.com</div>
            </button>
            <button
              type="button"
              data-tour-role="front_desk"
              disabled={isLoading}
              onClick={() => handleFastLogin('front_desk', 'frontdesk@keystay.com')}
              className="group px-1.5 py-2 rounded-md border border-slate-200 hover:border-slate-300 bg-slate-50/50 hover:bg-white text-left transition-all cursor-pointer hover:shadow-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
            >
              <div className="flex items-center gap-1.5 mb-0.5">
                <ConciergeBell className="w-3.5 h-3.5 shrink-0 text-slate-600 group-hover:text-slate-900 transition-colors" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-semibold text-xs text-slate-900">Front Desk</span>
              </div>
              <div className="text-[10px] text-slate-500 font-mono truncate">frontdesk@keystay.com</div>
            </button>
            <button
              type="button"
              data-tour-role="housekeeping"
              disabled={isLoading}
              onClick={() => handleFastLogin('housekeeping', 'housekeeping@keystay.com')}
              className="group px-1.5 py-2 rounded-md border border-slate-200 hover:border-slate-300 bg-slate-50/50 hover:bg-white text-left transition-all cursor-pointer hover:shadow-xs focus:outline-none focus:ring-1 focus:ring-slate-400"
            >
              <div className="flex items-center gap-1.5 mb-0.5 min-w-0">
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-slate-600 group-hover:text-slate-900 transition-colors" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-semibold text-xs text-slate-900">Housekeep</span>
              </div>
              <div className="text-[10px] text-slate-500 font-mono truncate">housekeeping@keystay.com</div>
            </button>

          </div>
          <div className="text-[10px] text-slate-400 text-center mt-2 font-mono">
            คลิกที่ปุ่มเพื่อเข้าใช้งานในฐานะบทบาทนั้นๆ ได้ทันที 1-Click
          </div>
        </div>
        )}
      </div>

      {/* Sub Footer Info */}
      <div className="mt-5 text-center text-[11px] text-slate-400 flex items-center justify-center gap-3">
        <span>KEYSTAY DEFENSE SYSTEM</span>
        <span>•</span>
        <span>CLOUDFLARE RBAC GATEWAY</span>
      </div>
    </div>
  );
};
