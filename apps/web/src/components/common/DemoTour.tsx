import { driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';
import { Compass, Play, X } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { clearAuthSession, getAuthRole, getAuthToken } from '@/lib/api';

type TourLang = 'th' | 'en';
type BiText = { th: string; en: string };
type RoleTab = 'all' | 'owner' | 'front_desk' | 'housekeeping';

interface TourStepDef {
  element?: string;
  title: BiText;
  description: BiText;
  side?: 'top' | 'bottom' | 'left' | 'right';
}

interface TourFlow {
  id: string;
  role: 'login' | 'owner' | 'front_desk' | 'housekeeping';
  route: string;
  label: BiText;
  desc: BiText;
  steps: TourStepDef[];
}

const LANG_KEY = 'keystay_tour_lang';
const SEEN_PREFIX = 'keystay_tour_seen_v2_';
const PENDING_KEY = 'keystay_pending_tour';

const TABS: { id: RoleTab; label: BiText }[] = [
  { id: 'all', label: { th: 'ทั้งหมด', en: 'All' } },
  { id: 'owner', label: { th: 'Owner (8)', en: 'Owner (8)' } },
  { id: 'front_desk', label: { th: 'Front Desk (4)', en: 'Front Desk (4)' } },
  { id: 'housekeeping', label: { th: 'Housekeep (1)', en: 'Housekeep (1)' } },
];

const FLOWS: TourFlow[] = [
  {
    id: 'login',
    role: 'login',
    route: '/login',
    label: { th: 'เข้าสู่ระบบด่วน 3 บทบาทโรงแรม', en: 'Login & 3 Hotel Roles' },
    desc: { th: 'เลือกเข้า Owner / Front Desk / Housekeeping ใน 1 คลิก', en: '1-click login for Owner, Front Desk, Housekeeping' },
    steps: [
      {
        element: '[data-tour="fast-login"]',
        title: { th: 'เข้าสู่ระบบด่วน 3 บทบาท (Fast Login)', en: '1-Click 3-Role Fast Login' },
        description: {
          th: 'คลิก Owner (บริหาร/รายงาน), Front Desk (ผังห้อง/จอง/บิล) หรือ Housekeeping (แม่บ้าน/ตรวจห้อง) บนฐานข้อมูล Demo D1 แยกจากระบบจริง',
          en: 'Jump into Owner, Front Desk, or Housekeeping portals on isolated Demo Cloudflare D1 databases.',
        },
        side: 'top',
      },
      {
        element: 'form',
        title: { th: 'ระบบ Auth ผ่าน RBAC Gateway', en: 'RBAC API Gateway Auth' },
        description: {
          th: 'เชื่อม 6 Microservices ผ่าน Cloudflare Workers พร้อม JWT และแยกสิทธิ์ตามบทบาทอย่างเข้มงวด',
          en: 'Secured by JWT across 6 Cloudflare Workers microservices with strict role guards.',
        },
        side: 'bottom',
      },
    ],
  },
  // ── Front Desk (4 features) ──
  {
    id: 'fd-room-matrix',
    role: 'front_desk',
    route: '/front-desk/room-matrix',
    label: { th: 'ผังห้องพัก (Room Matrix)', en: 'Live Room Matrix' },
    desc: { th: 'ดูสถานะห้องทุกชั้น เช็กอิน/เช็กเอาต์ และแจ้งซ่อมจากผังห้อง', en: 'Floor-by-floor status grid, check-in & room actions' },
    steps: [
      {
        element: 'main h1, main h2, header',
        title: { th: 'ผังห้องพักเรียลไทม์ (Room Matrix)', en: 'Real-Time Room Matrix' },
        description: {
          th: 'เห็นสถานะห้องทั้งหมดทันที (ว่าง / มีผู้เข้าพัก / รอทำความสะอาด / ปิดซ่อม) พร้อมตัวกรองแยกชั้นและประเภทห้อง',
          en: 'Inspect all room states (Available, Occupied, Dirty, Maintenance) with instant floor/type filters.',
        },
        side: 'bottom',
      },
      {
        element: 'main',
        title: { th: 'คลิกที่การ์ดห้องเพื่อดำเนินการทันที', en: 'Click Any Room Card' },
        description: {
          th: 'กดที่ห้องใดก็ได้เพื่อสร้างการจอง เช็กอินแขก ตรวจมินิบาร์ หรือส่งแจ้งซ่อมให้ช่างได้ในหน้าเดียว',
          en: 'Click any room tile to create a booking, check guests in, record minibar, or report room issues.',
        },
        side: 'top',
      },
    ],
  },
  {
    id: 'fd-reservations',
    role: 'front_desk',
    route: '/front-desk/reservations',
    label: { th: 'จัดการการจอง (Reservations)', en: 'Reservations & New Booking' },
    desc: { th: 'ค้นหาการจอง สร้างใบจองใหม่ และยืนยันสถานะห้องพัก', en: 'Search bookings, create reservations & manage stays' },
    steps: [
      {
        element: 'main button, main input',
        title: { th: 'ค้นหาและสร้างการจองใหม่', en: 'Search & Create Bookings' },
        description: {
          th: 'ค้นหาจากชื่อผู้เข้าพักหรือรหัสจอง และกดปุ่มสร้างการจองใหม่เพื่อเลือกห้อง วันเข้าพัก และยอดมัดจำ',
          en: 'Search by guest name or booking code, or open New Booking to pick rooms, dates, and deposit.',
        },
        side: 'bottom',
      },
      {
        element: 'main',
        title: { th: 'ตารางรายการจองทั้งหมด', en: 'Full Reservations Table' },
        description: {
          th: 'ดูสถานะการจองทั้งหมด กดเช็กอิน ยกเลิก หรือดูรายละเอียดผู้เข้าพักได้จากตารางนี้',
          en: 'Review every reservation status, trigger check-in, cancel, or inspect guest details.',
        },
        side: 'top',
      },
    ],
  },
  {
    id: 'fd-daily-ops',
    role: 'front_desk',
    route: '/front-desk/daily-operations',
    label: { th: 'ปฏิบัติการประจำวัน (Daily Operations)', en: 'Daily Check-In / Check-Out' },
    desc: { th: 'คิวแขกเช็กอิน (Arrivals) และเช็กเอาต์ (Departures) วันนี้', en: 'Today’s arrivals, departures & room readiness' },
    steps: [
      {
        element: 'main',
        title: { th: 'คิวรับเข้าพัก & ส่งออกประจำวัน', en: 'Daily Arrivals & Departures Queue' },
        description: {
          th: 'รวมรายการแขกที่ต้องเช็กอินและเช็กเอาต์วันนี้ไว้ที่เดียว พร้อมปุ่มอัปโหลดหลักฐานบัตรและยืนยันการเข้าพัก',
          en: 'Track today’s expected check-ins and check-outs, attach stay evidence, and complete handovers.',
        },
        side: 'top',
      },
    ],
  },
  {
    id: 'fd-cashier',
    role: 'front_desk',
    route: '/front-desk/cashier',
    label: { th: 'แคชเชียร์ & ออกใบเสร็จ PDF (Folio)', en: 'Cashier & PDF Folio Billing' },
    desc: { th: 'สรุปค่าห้อง ค่ามินิบาร์ รับชำระเงิน และพิมพ์ใบกำกับภาษี PDF', en: 'Settle room + minibar charges and export PDF receipts' },
    steps: [
      {
        element: 'main',
        title: { th: 'ระบบแคชเชียร์และใบเสร็จ Folio (PDF)', en: 'Cashier Folio & Tax Invoice PDF' },
        description: {
          th: 'ตรวจสอบยอดค่าห้อง + มินิบาร์ของแต่ละห้อง บันทึกการรับชำระเงิน และกดออกใบเสร็จ/ใบกำกับภาษีเป็น PDF ได้ทันที',
          en: 'Review room + minibar balances, record payments, and generate printable PDF receipts/tax invoices.',
        },
        side: 'top',
      },
    ],
  },
  // ── Owner / Admin (8 features) ──
  {
    id: 'owner-dashboard',
    role: 'owner',
    route: '/admin/dashboard',
    label: { th: 'แดชบอร์ดผู้บริหาร (Owner KPI)', en: 'Owner Executive Dashboard' },
    desc: { th: 'อัตราเข้าพัก (Occupancy), รายได้รวม และสถานะโรงแรม', en: 'Occupancy rate, revenue KPIs & hotel health' },
    steps: [
      {
        element: 'aside, nav',
        title: { th: 'เมนูผู้บริหารครบ 8 โมดูล', en: '8 Owner Management Modules' },
        description: {
          th: 'ควบคุมทุกมิติของโรงแรม: แดชบอร์ด, ห้องและราคา, รายงานรายได้, พนักงาน, มินิบาร์, งานแม่บ้าน, ช่างซ่อม และหลักฐานเข้าพัก',
          en: 'Full control over Dashboard, Rooms/Pricing, Reports, Users, Minibar, Tasks, Technicians, and Stay Evidence.',
        },
        side: 'right',
      },
      {
        element: 'main',
        title: { th: 'สรุป KPI และอัตราการเข้าพักเรียลไทม์', en: 'Live Occupancy & Revenue KPIs' },
        description: {
          th: 'ดูตัวเลขรายได้ อัตราห้องว่าง และคำแจ้งเตือนปัญหาห้องพักแบบเรียลไทม์จาก Microservices ทั้ง 6 ตัว',
          en: 'Real-time occupancy, revenue totals, and operational alerts aggregated across 6 microservices.',
        },
        side: 'top',
      },
    ],
  },
  {
    id: 'owner-rooms',
    role: 'owner',
    route: '/admin/rooms',
    label: { th: 'จัดการห้องพัก & ราคา (Rooms & Pricing)', en: 'Rooms & Dynamic Pricing' },
    desc: { th: 'เพิ่ม/แก้ไขห้องพัก ประเภทห้อง และปรับเรตราคาต่อคืน', en: 'Configure room inventory, types & nightly rates' },
    steps: [
      {
        element: 'main',
        title: { th: 'จัดการผังห้องและโครงสร้างราคา', en: 'Room Inventory & Pricing Manager' },
        description: {
          th: 'เพิ่มห้องใหม่ แก้ไขประเภทห้อง (Standard/Deluxe/Suite) และปรับราคาต่อคืนได้ทันที',
          en: 'Add rooms, edit room tiers (Standard/Deluxe/Suite), and update nightly pricing.',
        },
        side: 'top',
      },
    ],
  },
  {
    id: 'owner-reports',
    role: 'owner',
    route: '/admin/reports',
    label: { th: 'รายงานวิเคราะห์รายได้ (Reports)', en: 'Revenue & Analytics Reports' },
    desc: { th: 'กราฟรายได้ตามช่วงเวลา และส่งออกข้อมูลรายงาน', en: 'Date-filtered revenue charts & analytics' },
    steps: [
      {
        element: 'main',
        title: { th: 'รายงานรายได้และสถิติการเข้าพัก', en: 'Financial & Occupancy Analytics' },
        description: {
          th: 'กรองช่วงวันที่เพื่อดูแนวโน้มรายได้ เปรียบเทียบประเภทห้องขายดี และสรุปยอดรับชำระ',
          en: 'Filter date ranges to analyze revenue trends, top-performing room types, and payment breakdowns.',
        },
        side: 'top',
      },
    ],
  },
  {
    id: 'owner-users',
    role: 'owner',
    route: '/admin/users',
    label: { th: 'จัดการพนักงาน & สิทธิ์ (Users)', en: 'Staff & RBAC Management' },
    desc: { th: 'เพิ่มบัญชี Front Desk / Housekeeping และกำหนดสิทธิ์', en: 'Create staff accounts & assign RBAC roles' },
    steps: [
      {
        element: 'main',
        title: { th: 'จัดการบัญชีพนักงานและสิทธิ์ RBAC', en: 'Staff Directory & Role Controls' },
        description: {
          th: 'เพิ่ม ลบ หรือระงับบัญชีพนักงาน พร้อมกำหนดสิทธิ์การเข้าถึงระหว่าง Owner, Front Desk และ Housekeeping',
          en: 'Create, edit, or deactivate staff accounts across Owner, Front Desk, and Housekeeping roles.',
        },
        side: 'top',
      },
    ],
  },
  {
    id: 'owner-minibar',
    role: 'owner',
    route: '/admin/minibar',
    label: { th: 'แคตตาล็อกมินิบาร์ (Minibar)', en: 'Minibar Catalog & Stock' },
    desc: { th: 'ตั้งรายการเครื่องดื่ม/ขนมและราคาสำหรับคิดบิลหน้าเคาน์เตอร์', en: 'Manage minibar items & prices for Folio billing' },
    steps: [
      {
        element: 'main',
        title: { th: 'จัดการสินค้าและราคามินิบาร์', en: 'Minibar Item Catalog' },
        description: {
          th: 'กำหนดรายการเครื่องดื่ม/ของว่างและราคาขาย ซึ่งจะเชื่อมต่อเข้าหน้า Cashier Folio โดยอัตโนมัติ',
          en: 'Configure minibar snacks and drinks that sync automatically into Front Desk Cashier Folio.',
        },
        side: 'top',
      },
    ],
  },
  {
    id: 'owner-tasks',
    role: 'owner',
    route: '/admin/tasks',
    label: { th: 'ติดตามงานแม่บ้าน (Housekeeping Tasks)', en: 'Housekeeping Task Monitor' },
    desc: { th: 'ดูสถานะการทำความสะอาดและมอบหมายงานให้แม่บ้าน', en: 'Assign and monitor room cleaning tasks' },
    steps: [
      {
        element: 'main',
        title: { th: 'ศูนย์ติดตามงานทำความสะอาดห้องพัก', en: 'Housekeeping Task Oversight' },
        description: {
          th: 'ดูคิวห้องที่รอทำความสะอาด ตรวจสอบระยะเวลาทำงาน และเช็กว่าห้องไหนพร้อมขายแล้ว',
          en: 'Track pending cleaning jobs, inspect completion times, and confirm rooms ready for check-in.',
        },
        side: 'top',
      },
    ],
  },
  {
    id: 'owner-technicians',
    role: 'owner',
    route: '/admin/technicians',
    label: { th: 'ช่างซ่อมบำรุง (Maintenance)', en: 'Maintenance & Technicians' },
    desc: { th: 'รายชื่อช่างซ่อมภายนอกและประวัติแจ้งซ่อมอุปกรณ์ห้องพัก', en: 'Outsource technician contacts & repair logs' },
    steps: [
      {
        element: 'main',
        title: { th: 'จัดการช่างซ่อมบำรุงและงานแจ้งซ่อม', en: 'Maintenance Contacts & Repairs' },
        description: {
          th: 'เก็บบันทึกรายชื่อช่างแอร์/ไฟฟ้า/ประปา และติดตามเคสแจ้งซ่อมที่ส่งมาจากแม่บ้านหรือฟรอนต์',
          en: 'Maintain technician contacts and track repair tickets reported by Housekeeping or Front Desk.',
        },
        side: 'top',
      },
    ],
  },
  {
    id: 'owner-evidence',
    role: 'owner',
    route: '/admin/stay-evidence',
    label: { th: 'หลักฐานการเข้าพัก (Stay Evidence)', en: 'Stay Evidence Archive' },
    desc: { th: 'ดูรูปภาพหลักฐานการเช็กอินและสภาพห้องที่อัปโหลดขึ้น R2', en: 'Review R2-stored check-in & room inspection photos' },
    steps: [
      {
        element: 'main',
        title: { th: 'คลังภาพหลักฐานการเข้าพัก (Cloudflare R2)', en: 'Stay Evidence Photos (Cloudflare R2)' },
        description: {
          th: 'ตรวจสอบรูปถ่ายหลักฐานการเข้าพักและภาพความเสียหายห้องพักที่เก็บไว้บน Cloudflare R2 ย้อนหลังได้ครบถ้วน',
          en: 'Audit check-in documents and room condition photos securely stored in Cloudflare R2.',
        },
        side: 'top',
      },
    ],
  },
  // ── Housekeeping (1 full portal) ──
  {
    id: 'hk-portal',
    role: 'housekeeping',
    route: '/housekeeping',
    label: { th: 'พอร์ทัลแม่บ้าน (Housekeeping Portal)', en: 'Housekeeping Mobile Portal' },
    desc: { th: 'รับคิวทำความสะอาด อัปเดตห้องพร้อมขาย และถ่ายรูปแจ้งซ่อม', en: 'Clean queue, mark rooms ready & report issues' },
    steps: [
      {
        element: 'main',
        title: { th: 'คิวทำความสะอาดและแจ้งซ่อมสำหรับแม่บ้าน', en: 'Housekeeping Task & Issue Portal' },
        description: {
          th: 'กดรับงานทำความสะอาด อัปเดตสถานะห้องเป็นสะอาดพร้อมขาย (Ready) หรือกดแจ้งซ่อมพร้อมแนบรูปถ่ายส่งถึง Owner ทันที',
          en: 'Accept cleaning tasks, mark rooms Ready for Front Desk, or report maintenance issues with photo evidence.',
        },
        side: 'top',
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
  const currentRole = getAuthToken() ? getAuthRole() : null;
  const [activeTab, setActiveTab] = useState<RoleTab>(() =>
    currentRole === 'owner' || currentRole === 'front_desk' || currentRole === 'housekeeping'
      ? currentRole
      : 'all',
  );
  const driverRef = useRef<ReturnType<typeof driver> | null>(null);
  const activeFlowRef = useRef<string | null>(null);

  const visibleFlows = useMemo(() => {
    const featureFlows = FLOWS.filter((f) => f.role !== 'login');
    return activeTab === 'all' ? FLOWS : featureFlows.filter((f) => f.role === activeTab);
  }, [activeTab]);

  const runSteps = useCallback(
    (steps: DriveStep[], flowId: string, useLang: TourLang, startIndex = 0) => {
      if (driverRef.current) {
        driverRef.current.destroy();
        driverRef.current = null;
      }
      if (steps.length === 0) return;

      activeFlowRef.current = flowId;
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
    [],
  );

  const startFlow = useCallback(
    (flowId: string, overrideLang?: TourLang, startIndex = 0) => {
      const flow = FLOWS.find((f) => f.id === flowId) ?? FLOWS[0];
      const useLang = overrideLang ?? lang;
      const role = getAuthToken() ? getAuthRole() : null;

      // Cross-role switch: store pending flow, jump to /login, spotlight that role's Fast Login button
      if (flow.role !== 'login' && role !== flow.role) {
        try {
          sessionStorage.setItem(PENDING_KEY, flow.id);
        } catch {}
        if (role) {
          clearAuthSession();
        }
        setMenuOpen(false);
        if (location.pathname !== '/login') {
          navigate(`/login?needRole=${flow.role}&pending=${flow.id}`);
        } else {
          const btnSel = `[data-tour-role="${flow.role}"]`;
          const roleNames: Record<string, string> = {
            owner: 'Owner',
            front_desk: 'Front Desk',
            housekeeping: 'Housekeeping',
          };
          runSteps(
            [
              {
                element: document.querySelector(btnSel) ? btnSel : '[data-tour="fast-login"]',
                popover: {
                  title:
                    useLang === 'th'
                      ? `คลิกเข้าสู่ระบบ ${roleNames[flow.role]} ก่อน`
                      : `Click ${roleNames[flow.role]} Fast Login`,
                  description:
                    useLang === 'th'
                      ? `ฟีเจอร์ "${flow.label.th}" อยู่ในสิทธิ์ ${roleNames[flow.role]} — กดปุ่มนี้แล้วระบบจะพาไปหน้านั้นพร้อมเริ่มทัวร์ให้อัตโนมัติ!`
                      : `"${flow.label.en}" belongs to ${roleNames[flow.role]} — click here and we will auto-open that feature tour!`,
                  side: 'top',
                  align: 'center',
                },
              },
            ],
            flow.id,
            useLang,
            0,
          );
        }
        return;
      }

      if (flow.route && location.pathname !== flow.route) {
        setMenuOpen(false);
        navigate(`${flow.route}?tour=${flow.id}`);
        return;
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

      runSteps(steps, flow.id, useLang, startIndex);
    },
    [lang, location.pathname, navigate, runSteps],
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
    const role = getAuthToken() ? getAuthRole() : null;
    if (role === 'owner' || role === 'front_desk' || role === 'housekeeping') {
      setActiveTab(role);
    }

    const params = new URLSearchParams(location.search);
    const needRole = params.get('needRole');
    const pendingParam = params.get('pending');

    // On /login redirected from cross-role click: spotlight the target Fast Login button
    if (location.pathname === '/login' && needRole && pendingParam) {
      const pf = FLOWS.find((f) => f.id === pendingParam);
      if (pf) {
        const timer = window.setTimeout(() => {
          const btnSel = `[data-tour-role="${needRole}"]`;
          runSteps(
            [
              {
                element: document.querySelector(btnSel) ? btnSel : '[data-tour="fast-login"]',
                popover: {
                  title: lang === 'th' ? `คลิกปุ่มนี้เพื่อเปิด ${pf.label.th}` : `Click here to open ${pf.label.en}`,
                  description:
                    lang === 'th'
                      ? 'กดปุ่ม Fast Login นี้เพื่อเข้าสู่ระบบ จากนั้นระบบจะพาไปหน้าฟีเจอร์ที่เลือกพร้อมเริ่มทัวร์ให้อัตโนมัติ!'
                      : 'Click this Fast Login button and we will jump straight into your selected feature tour!',
                  side: 'top',
                  align: 'center',
                },
              },
            ],
            pf.id,
            lang,
            0,
          );
        }, 450);
        return () => window.clearTimeout(timer);
      }
    }

    // After login: resume pending cross-role flow automatically!
    let pending: string | null = null;
    try {
      pending = sessionStorage.getItem(PENDING_KEY);
    } catch {}
    if (pending && role) {
      const pf = FLOWS.find((f) => f.id === pending);
      if (pf && pf.role === role) {
        if (location.pathname !== pf.route) {
          navigate(`${pf.route}?tour=${pf.id}`, { replace: true });
          return undefined;
        }
        try {
          sessionStorage.removeItem(PENDING_KEY);
        } catch {}
        const timer = window.setTimeout(() => startFlow(pf.id), 650);
        return () => window.clearTimeout(timer);
      }
    }

    const requestedFlow = params.get('tour');
    const matchingFlow = FLOWS.find((f) => f.route === location.pathname);
    const pageKey = matchingFlow?.id ?? (location.pathname.startsWith('/login') ? 'login' : 'portal');

    let seen = false;
    try {
      seen = localStorage.getItem(`${SEEN_PREFIX}${pageKey}`) === '1';
    } catch {}

    if (requestedFlow || (!seen && matchingFlow)) {
      const timer = window.setTimeout(() => {
        try {
          localStorage.setItem(`${SEEN_PREFIX}${pageKey}`, '1');
        } catch {}
        startFlow(requestedFlow || matchingFlow!.id);
      }, 650);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [lang, location.pathname, location.search, navigate, runSteps, startFlow]);

  useEffect(() => {
    return () => {
      driverRef.current?.destroy();
    };
  }, []);

  return (
    <div className="fixed right-4 bottom-4 z-50 flex flex-col items-end gap-2">
      {menuOpen && (
        <div className="w-80 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-2xl backdrop-blur-xl sm:w-88">
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Compass className="h-4 w-4 text-slate-800" />
              <span>{lang === 'th' ? 'คู่มือทุกฟีเจอร์ (14 Flows)' : 'All Features Guide (14 Flows)'}</span>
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

          <div className="mb-2 flex gap-1 overflow-x-auto pb-0.5">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label[lang]}
              </button>
            ))}
          </div>

          <div className="max-h-64 space-y-1 overflow-y-auto pr-0.5">
            {visibleFlows.map((flow) => (
              <button
                key={flow.id}
                type="button"
                onClick={() => startFlow(flow.id)}
                className="flex w-full cursor-pointer items-start gap-2 rounded-xl border border-transparent px-2.5 py-2 text-left transition-colors hover:border-slate-200 hover:bg-slate-50"
              >
                <Play className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-slate-800 text-slate-800" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-xs font-bold text-slate-900">{flow.label[lang]}</span>
                    <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-600">
                      {flow.role.replace('_', ' ')}
                    </span>
                  </div>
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
        <span>{lang === 'th' ? 'คู่มือทุกฟีเจอร์' : 'Feature Guide'}</span>
        <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] uppercase text-slate-700">
          {lang}
        </span>
      </button>
    </div>
  );
};
