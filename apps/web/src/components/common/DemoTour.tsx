import { driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';
import { Compass, Play, X } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

type TourLang = 'th' | 'en';
type BiText = { th: string; en: string };

interface TourStepDef {
  element?: string;
  title: BiText;
  description: BiText;
  side?: 'top' | 'bottom' | 'left' | 'right';
}

interface TourFlow {
  id: string;
  label: BiText;
  desc: BiText;
  navigateTo?: string;
  steps: TourStepDef[];
}

const LANG_KEY = 'keystay_tour_lang';
const SEEN_PREFIX = 'keystay_tour_seen_';

const FLOWS: TourFlow[] = [
  {
    id: 'login',
    label: { th: 'เริ่มต้นใช้งาน & 3 บทบาทโรงแรม', en: 'Login & 3 Hotel Roles' },
    desc: { th: 'เข้าใช้งาน Owner / Front Desk / Housekeeping ใน 1 คลิก', en: '1-click sign-in for Owner, Front Desk, Housekeeping' },
    navigateTo: '/login',
    steps: [
      {
        element: '[data-tour="fast-login"]',
        title: { th: 'เข้าสู่ระบบด่วน 3 บทบาท (Fast Login)', en: '1-Click Hotel Role Login' },
        description: {
          th: 'เลือกทดลองได้ทันทีทั้ง Owner (ผู้บริหาร), Front Desk (ต้อนรับ & จองห้อง), และ Housekeeping (แม่บ้าน & ตรวจห้อง) บน Cloudflare D1 แยกจากระบบจริง',
          en: 'Jump into Owner, Front Desk (Room Matrix & Reservations), or Housekeeping portals on isolated Demo Cloudflare D1 databases.',
        },
        side: 'top',
      },
      {
        element: 'form',
        title: { th: 'ระบบยืนยันตัวตน RBAC Gateway', en: 'RBAC Gateway Auth' },
        description: {
          th: 'บนเว็บ Live จะซ่อนปุ่ม Fast Login และใช้ JWT Authentication ผ่าน API Gateway ที่แยกสิทธิ์แต่ละ Microservice',
          en: 'On Live production, Fast Login is hidden and secured via JWT auth across 6 Cloudflare Workers microservices.',
        },
        side: 'bottom',
      },
    ],
  },
  {
    id: 'portal',
    label: { th: 'ภาพรวมหน้า Portal นี้', en: 'Current Portal Tour' },
    desc: { th: 'แนะนำเมนูหลักและพื้นที่จัดการห้องพัก', en: 'Explore sidebar navigation & hotel workspace' },
    steps: [
      {
        element: 'aside, nav',
        title: { th: 'เมนูการทำงานตามบทบาท', en: 'Role-Specific Navigation' },
        description: {
          th: 'สลับดูผังห้องพัก (Room Matrix), การจอง, เช็กอิน/เช็กเอาต์, บิลแคชเชียร์, แม่บ้าน, มินิบาร์ และรายงานวิเคราะห์รายได้',
          en: 'Navigate Room Matrix, Reservations, Check-in/out, Cashier Folio, Housekeeping tasks, Minibar, and Revenue Analytics.',
        },
        side: 'right',
      },
      {
        element: 'main',
        title: { th: 'พื้นที่ปฏิบัติการโรงแรมแบบเรียลไทม์', en: 'Live Hotel Operations Area' },
        description: {
          th: 'ทดลองสร้างการจอง เช็กอิน เปลี่ยนสถานะห้อง หรือส่งงานให้แม่บ้านได้เลย ทุกอย่างเชื่อมผ่าน 6 Microservices จริงบน Demo D1',
          en: 'Try creating bookings, checking guests in, updating room status, or assigning housekeeping — backed by 6 live Demo microservices.',
        },
        side: 'top',
      },
    ],
  },
  {
    id: 'roles-guide',
    label: { th: 'คู่มือ 3 บทบาทใน KeyStay', en: '3-Role Architecture Guide' },
    desc: { th: 'Owner / Front Desk / Housekeeping ทำอะไรได้บ้าง', en: 'What each hotel role can test' },
    steps: [
      {
        title: { th: '1. Owner (owner@keystay.com)', en: '1. Owner (owner@keystay.com)' },
        description: {
          th: 'แดชบอร์ดผู้บริหาร ดูอัตราเข้าพัก รายได้ จัดการราคาห้อง พนักงาน มินิบาร์ และหลักฐานการเข้าพัก',
          en: 'Executive analytics, occupancy & revenue reports, room pricing, staff management, minibar catalog, and stay evidence.',
        },
      },
      {
        title: { th: '2. Front Desk (frontdesk@keystay.com)', en: '2. Front Desk (frontdesk@keystay.com)' },
        description: {
          th: 'ผังห้องพัก (Room Matrix), รับจองห้อง, เช็กอิน-เช็กเอาต์ประจำวัน และออกใบเสร็จ Folio (PDF)',
          en: 'Interactive Room Matrix, reservation booking, daily check-in/out operations, and Cashier Folio PDF billing.',
        },
      },
      {
        title: { th: '3. Housekeeping (housekeeping@keystay.com)', en: '3. Housekeeping (housekeeping@keystay.com)' },
        description: {
          th: 'รับรายการทำความสะอาดห้อง อัปเดตสถานะห้องพร้อมขาย และแจ้งซ่อมบำรุงแบบเรียลไทม์',
          en: 'Receive room cleaning tasks, mark rooms Ready/Inspected, and log maintenance issues in real time.',
        },
      },
    ],
  },
];

function getInitialLang(): TourLang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'th' || saved === 'en') return saved;
  } catch {}
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('th')
    ? 'th'
    : 'en';
}

export const DemoTour: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [lang, setLang] = useState<TourLang>(getInitialLang);
  const [menuOpen, setMenuOpen] = useState(false);
  const driverRef = useRef<ReturnType<typeof driver> | null>(null);
  const activeFlowRef = useRef<string | null>(null);

  const startFlow = useCallback(
    (flowId: string, overrideLang?: TourLang, startIndex = 0) => {
      const flow = FLOWS.find((f) => f.id === flowId) ?? FLOWS[0];
      if (flow.navigateTo && location.pathname !== flow.navigateTo) {
        setMenuOpen(false);
        navigate(`${flow.navigateTo}?tour=${flow.id}`);
        return;
      }

      const useLang = overrideLang ?? lang;
      if (driverRef.current) {
        driverRef.current.destroy();
        driverRef.current = null;
      }

      const steps: DriveStep[] = flow.steps
        .filter((s) => !s.element || document.querySelector(s.element))
        .map((s) => ({
          element: s.element,
          popover: {
            title: s.title[useLang],
            description: s.description[useLang],
            side: s.side ?? 'bottom',
            align: 'center',
          },
        }));

      if (steps.length === 0) return;

      activeFlowRef.current = flow.id;
      setMenuOpen(false);

      const d = driver({
        showProgress: true,
        animate: true,
        allowClose: true,
        overlayOpacity: 0.55,
        stagePadding: 6,
        nextBtnText: useLang === 'th' ? 'ถัดไป →' : 'Next →',
        prevBtnText: useLang === 'th' ? '← ย้อนกลับ' : '← Back',
        doneBtnText: useLang === 'th' ? 'เสร็จสิ้น' : 'Done',
        progressText: useLang === 'th' ? '{{current}} / {{total}}' : '{{current}} of {{total}}',
        steps,
        onDestroyed: () => {
          activeFlowRef.current = null;
          driverRef.current = null;
        },
      });

      driverRef.current = d;
      d.drive(Math.min(startIndex, steps.length - 1));
    },
    [lang, location.pathname, navigate],
  );

  const toggleLang = (next: TourLang) => {
    setLang(next);
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {}
    if (activeFlowRef.current && driverRef.current) {
      const idx = driverRef.current.getActiveIndex() ?? 0;
      startFlow(activeFlowRef.current, next, idx);
    }
  };

  useEffect(() => {
    const pageKey = location.pathname.startsWith('/login') ? 'login' : 'portal';
    const params = new URLSearchParams(location.search);
    const requestedFlow = params.get('tour');

    let seen = false;
    try {
      seen = localStorage.getItem(`${SEEN_PREFIX}${pageKey}`) === '1';
    } catch {}

    if (requestedFlow || !seen) {
      const timer = window.setTimeout(() => {
        try {
          localStorage.setItem(`${SEEN_PREFIX}${pageKey}`, '1');
        } catch {}
        startFlow(requestedFlow || pageKey);
      }, 650);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [location.pathname, location.search, startFlow]);

  useEffect(() => {
    return () => {
      driverRef.current?.destroy();
    };
  }, []);

  return (
    <div className="fixed right-4 bottom-4 z-50 flex flex-col items-end gap-2">
      {menuOpen && (
        <div className="w-72 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-2xl backdrop-blur-xl sm:w-80">
          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Compass className="h-4 w-4 text-slate-800" />
              <span>{lang === 'th' ? 'คู่มือทดลองใช้งาน (Demo)' : 'Interactive Demo Guide'}</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="flex rounded-full bg-slate-100 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => toggleLang('th')}
                  className={`cursor-pointer rounded-full px-2 py-0.5 transition-colors ${
                    lang === 'th' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  TH
                </button>
                <button
                  type="button"
                  onClick={() => toggleLang('en')}
                  className={`cursor-pointer rounded-full px-2 py-0.5 transition-colors ${
                    lang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  EN
                </button>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close guide menu"
                className="cursor-pointer rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            {FLOWS.map((flow) => (
              <button
                key={flow.id}
                type="button"
                onClick={() => startFlow(flow.id)}
                className="flex w-full cursor-pointer items-start gap-2.5 rounded-xl border border-transparent px-2.5 py-2 text-left transition-colors hover:border-slate-200 hover:bg-slate-50"
              >
                <Play className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-slate-800 text-slate-800" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">{flow.label[lang]}</div>
                  <div className="text-[11px] text-slate-500">{flow.desc[lang]}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setMenuOpen((o) => !o)}
        className="flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 bg-white/95 px-3.5 py-2 text-xs font-bold text-slate-900 shadow-lg backdrop-blur-md transition-all hover:scale-[1.03] hover:bg-slate-900 hover:text-white active:scale-[0.98]"
      >
        <Compass className="h-4 w-4 shrink-0" />
        <span>{lang === 'th' ? 'คู่มือทัวร์' : 'Tour Guide'}</span>
        <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] uppercase text-slate-700">
          {lang}
        </span>
      </button>
    </div>
  );
};
