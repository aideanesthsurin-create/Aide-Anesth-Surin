import type { ActivityAlbumItem, Announcement } from '../types/anesthesiology';

import heroOrImg from '../assets/images/hero_anesthesiology_or_1796186732943.jpg';
import clinicalTeamImg from '../assets/images/dept_clinical_team_1796186731980.jpg';
import pacuCareImg from '../assets/images/facility_pacu_care_1796186734648.jpg';
import chiefPortraitImg from '../assets/images/avatar_dept_chief_1796186733755.jpg';
import albumWorkshopImg from '../assets/images/album_airway_workshop_1796264969047.jpg';
import albumConferenceImg from '../assets/images/album_anesthesia_conference_1796264970014.jpg';
import albumOutreachImg from '../assets/images/album_patient_safety_day_1796264968485.jpg';
import albumWellnessImg from '../assets/images/album_team_wellness_1796264969944.jpg';

export const DEPARTMENT_IMAGES = {
  heroOr: heroOrImg,
  clinicalTeam: clinicalTeamImg,
  pacuCare: pacuCareImg,
  chiefPortrait: chiefPortraitImg,
  albumWorkshop: albumWorkshopImg,
  albumConference: albumConferenceImg,
  albumOutreach: albumOutreachImg,
  albumWellness: albumWellnessImg,
} as const;

export interface ClinicalServiceItem {
  number: string;
  title: string;
  englishTitle: string;
  description: string;
  availability: string;
}

export const CLINICAL_SERVICES: ClinicalServiceItem[] = [
  {
    number: '01.',
    title: 'การระงับความรู้สึกเพื่อการผ่าตัดและหัตถการ',
    englishTitle: 'General & Regional Anesthesia',
    description:
      'ให้บริการระงับความรู้สึกทั้งแบบดมยาสลบ ฉีดยาชาเข้าช่องไขสันหลัง และการสกัดกั้นเส้นประสาทส่วนปลายด้วยเครื่องอัลตราซาวด์สำหรับผู้ป่วยทุกสาขาศัลยกรรม สูติ-นรีเวชกรรม ออร์โธปิดิกส์ และผ่าตัดฉุกเฉิน',
    availability: 'บริการ 24 ชั่วโมง · ห้องผ่าตัดหลัก 14 ห้อง',
  },
  {
    number: '02.',
    title: 'คลินิกประเมินและเตรียมความพร้อมก่อนผ่าตัด',
    englishTitle: 'Pre-Anesthetic Evaluation Clinic (PAC)',
    description:
      'คัดกรองและประเมินความเสี่ยงทางวิสัญญีก่อนเข้ารับการผ่าตัด วางแผนการให้ยาระงับความรู้สึกเฉพาะราย และให้คำแนะนำแก่ผู้ป่วยและญาติเพื่อความปลอดภัยสูงสุด',
    availability: 'จันทร์–ศุกร์ 08:30–16:00 น. · อาคารผู้ป่วยนอก',
  },
  {
    number: '03.',
    title: 'การบริบาลผู้ป่วยระยะพักฟื้นหลังผ่าตัด',
    englishTitle: 'Post-Anesthesia Care Unit (PACU)',
    description:
      'เฝ้าระวังสัญญาณชีพ ระดับความรู้สึกตัว ระบบทางเดินหายใจ และการฟื้นตัวจากยาสลบอย่างใกล้ชิดโดยพยาบาลวิสัญญีและวิสัญญีแพทย์ก่อนส่งกลับหอผู้ป่วย',
    availability: 'ติดตามต่อเนื่องทุกเตียง · 12 เตียงเฝ้าระวัง',
  },
  {
    number: '04.',
    title: 'คลินิกระงับปวดเฉียบพลันและปวดเรื้อรัง',
    englishTitle: 'Acute & Chronic Pain Service',
    description:
      'วางแผนควบคุมความปวดหลังผ่าตัดด้วยเครื่อง PCA และเทคนิค Multimodal Analgesia รวมถึงการดูแลผู้ป่วยปวดเรื้อรังและผู้ป่วยประคับประคองร่วมกับทีมสหสาขาวิชาชีพ',
    availability: 'ตรวจเยี่ยมหอผู้ป่วยทุกวัน · คลินิกเฉพาะทาง',
  },
];

export interface PublicStaffMember {
  id: string;
  name: string;
  position: string;
  unit: string;
  specialty: string;
}

export const PUBLIC_ROSTER_HIGHLIGHTS: PublicStaffMember[] = [
  {
    id: 'st-01',
    name: 'นพ.สมชาย ประเสริฐ',
    position: 'นายแพทย์เชี่ยวชาญ · หัวหน้ากลุ่มงานวิสัญญีวิทยา',
    unit: 'ทีมบริหารและวิสัญญีแพทย์',
    specialty: 'วิสัญญีวิทยาโรคหัวใจและทรวงอก · การบริหารความเสี่ยงทางคลินิก',
  },
  {
    id: 'st-02',
    name: 'พญ.สุภาพร จันทร์เพ็ญ',
    position: 'นายแพทย์ชำนาญการพิเศษ',
    unit: 'วิสัญญีแพทย์',
    specialty: 'วิสัญญีเด็กและการระงับปวดเฉียบพลัน',
  },
  {
    id: 'st-03',
    name: 'นพ.ธนากร ศรีสุรินทร์',
    position: 'นายแพทย์ชำนาญการ',
    unit: 'วิสัญญีแพทย์',
    specialty: 'Regional Anesthesia & Ultrasound-Guided Nerve Block',
  },
  {
    id: 'st-04',
    name: 'นางสาวรัตนา วงศ์สุวรรณ',
    position: 'พยาบาลวิชาชีพชำนาญการพิเศษ · หัวหน้าพยาบาลวิสัญญี',
    unit: 'งานการพยาบาลวิสัญญี',
    specialty: 'บริหารอัตรากำลังห้องผ่าตัดและมาตรฐานความปลอดภัย HA',
  },
  {
    id: 'st-05',
    name: 'นางสาวณัฐธิดา บุญมี',
    position: 'พยาบาลวิชาชีพชำนาญการ (วิสัญญีพยาบาล)',
    unit: 'หน่วยดูแลหลังผ่าตัด (PACU)',
    specialty: 'การเฝ้าระวังทางเดินหายใจและฟื้นตัวหลังผ่าตัด',
  },
  {
    id: 'st-06',
    name: 'นายกิตติพงษ์ ทองดี',
    position: 'เจ้าพนักงานธุรการปฏิบัติงาน',
    unit: 'งานบริหารทั่วไปและทรัพยากรบุคคลกลุ่มงาน',
    specialty: 'ประสานงานทะเบียนวันลา ครุภัณฑ์ และระบบสารสนเทศหน่วยงาน',
  },
];

export interface LeavePolicyItem {
  type: string;
  civilServant: string;
  govEmployee: string;
  note: string;
}

export const GOVERNMENT_LEAVE_POLICIES: LeavePolicyItem[] = [
  {
    type: 'ลาพักผ่อนประจำปี',
    civilServant: '10 วันทำการ/ปี (สะสมรวมสูงสุด 20–30 วัน)',
    govEmployee: '10 วันทำการ/ปี (ตามระเบียบสำนักนายกรัฐมนตรี)',
    note: 'ควรยื่นล่วงหน้าอย่างน้อย 3 วันทำการ เพื่อจัดสรรเวรห้องผ่าตัด',
  },
  {
    type: 'ลาป่วย',
    civilServant: 'ไม่เกิน 60 วันทำการ/ปีงบประมาณ',
    govEmployee: 'ไม่เกิน 60 วันทำการ/ปีงบประมาณ',
    note: 'ลาป่วยตั้งแต่ 3 วันขึ้นไป กรุณาแนบใบรับรองแพทย์ประกอบการพิจารณา',
  },
  {
    type: 'ลากิจส่วนตัว',
    civilServant: 'ไม่เกิน 45 วันทำการ/ปี (ปีแรก 15 วัน)',
    govEmployee: 'ไม่เกิน 15–45 วันทำการ (ตามประเภทสัญญาจ้าง)',
    note: 'ระบุผู้ปฏิบัติงานแทนในเวรหรือห้องผ่าตัดที่รับผิดชอบให้ชัดเจน',
  },
  {
    type: 'ลาไปศึกษา ฝึกอบรม ประชุมวิชาการ',
    civilServant: 'ตามระยะเวลาโครงการที่ได้รับอนุมัติ',
    govEmployee: 'ตามสิทธิและคำสั่งอนุมัติจากโรงพยาบาล',
    note: 'แนบหนังสือเชิญประชุมวิชาการทางวิสัญญีหรือเอกสารราชการประกอบ',
  },
];

export const DEFAULT_ANNOUNCEMENTS: Omit<Announcement, 'createdAt' | 'updatedAt'>[] = [
  {
    announcementId: 'ann_ita_2569_01',
    title: 'แนวทางการขออนุญาตลาและจัดสรรอัตรากำลังห้องผ่าตัด ประจำปีงบประมาณ 2570',
    category: 'circular',
    summary:
      'กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์ ขอความร่วมมือบุคลากรยื่นคำขอลาพักผ่อนและลากิจผ่านระบบออนไลน์ล่วงหน้าอย่างน้อย 3 วันทำการ พร้อมระบุชื่อผู้ปฏิบัติงานแทน เพื่อรักษามาตรฐานความปลอดภัยของผู้ป่วยในห้องผ่าตัด',
    publishedDate: '2026-11-28',
    authorUid: 'system',
    authorName: 'หัวหน้ากลุ่มงานวิสัญญีวิทยา',
    isPinned: true,
    isPublished: true,
  },
  {
    announcementId: 'ann_ita_2569_02',
    title: 'การเปิดเผยข้อมูลสาธารณะ (ITA) สรุปผลการประเมินความพึงพอใจและตัวชี้วัดความปลอดภัยทางวิสัญญี',
    category: 'ita',
    summary:
      'รายงานสรุปผลการดำเนินงานตามตัวชี้วัดคุณภาพบริการวิสัญญี ประจำไตรมาสที่ 4 และแนวทางปฏิบัติตามหลักธรรมาภิบาลของหน่วยงานภาครัฐ ประจำปี 2569–2570',
    publishedDate: '2026-11-20',
    authorUid: 'system',
    authorName: 'คณะกรรมการพัฒนาคุณภาพกลุ่มงาน',
    isPinned: false,
    isPublished: true,
  },
  {
    announcementId: 'ann_sop_2569_03',
    title: 'คู่มือการปฏิบัติงาน (SOP) การเตรียมอุปกรณ์ช่วยใส่ท่อช่วยหายใจกรณีฉุกเฉิน (Difficult Airway)',
    category: 'sop',
    summary:
      'ทบทวนขั้นตอนการตรวจสอบ Video Laryngoscope และรถอุปกรณ์ทางเดินหายใจฉุกเฉินก่อนเริ่มปฏิบัติงานเวรเช้าและเวรบ่ายทุกห้องผ่าตัด',
    publishedDate: '2026-11-12',
    authorUid: 'system',
    authorName: 'งานการพยาบาลวิสัญญี',
    isPinned: false,
    isPublished: true,
  },
  {
    announcementId: 'ann_news_2569_04',
    title: 'เปิดใช้งานระบบแจ้งเตือนการอนุมัติวันลาผ่าน LINE และอีเมลอัตโนมัติสำหรับเจ้าหน้าที่กลุ่มงาน',
    category: 'news',
    summary:
      'เจ้าหน้าที่สามารถตั้งค่า LINE User ID และอีเมลในเมนูข้อมูลส่วนตัวภายในระบบจองวันลา เพื่อรับการแจ้งเตือนทันทีเมื่อหัวหน้างานและฝ่ายบุคคลอนุมัติคำขอลา พร้อมรองรับการเข้าสู่ระบบด้วย Username/Password รายบุคคล',
    imageUrl: DEPARTMENT_IMAGES.albumConference,
    publishedDate: '2026-12-01',
    authorUid: 'system',
    authorName: 'งานบริหารทรัพยากรบุคคลกลุ่มงาน',
    isPinned: true,
    isPublished: true,
  },
];

export const DEFAULT_ACTIVITY_ALBUMS: Omit<ActivityAlbumItem, 'createdAt' | 'updatedAt'>[] = [
  {
    albumId: 'alb_2569_workshop_airway',
    title: 'อบรมเชิงปฏิบัติการกู้ชีพขั้นสูงและทักษะ Video Laryngoscopy ประจำปี 2569',
    category: 'workshop',
    eventDate: '2026-11-22',
    description:
      'วิสัญญีแพทย์และพยาบาลวิสัญญีร่วมฝึกทักษะการจัดการทางเดินหายใจยาก (Difficult Airway) และการใส่ท่อช่วยหายใจด้วย Video Laryngoscope กับหุ่นจำลอง ณ ศูนย์ฝึกทักษะทางคลินิก โรงพยาบาลสุรินทร์',
    imageUrl: DEPARTMENT_IMAGES.albumWorkshop,
    galleryImages: [
      DEPARTMENT_IMAGES.albumWorkshop,
      DEPARTMENT_IMAGES.clinicalTeam,
      DEPARTMENT_IMAGES.heroOr,
    ],
    photographer: 'งานพัฒนาคุณภาพและวิชาการกลุ่มงานวิสัญญี',
    isPinned: true,
    isPublished: true,
    authorUid: 'system',
    authorName: 'หัวหน้ากลุ่มงานวิสัญญีวิทยา',
  },
  {
    albumId: 'alb_2569_conference_annual',
    title: 'ประชุมวิชาการความปลอดภัยทางวิสัญญีและแนวทาง Pre-Anesthetic Care ภาคอีสาน',
    category: 'conference',
    eventDate: '2026-11-10',
    description:
      'ทีมสหสาขาวิชาชีพกลุ่มงานวิสัญญีวิทยาแลกเปลี่ยนองค์ความรู้ด้าน Enhanced Recovery After Surgery (ERAS) และการประเมินความเสี่ยงผู้ป่วยก่อนผ่าตัดเพื่อยกระดับคุณภาพการบริบาลผู้ป่วยในจังหวัดสุรินทร์',
    imageUrl: DEPARTMENT_IMAGES.albumConference,
    galleryImages: [
      DEPARTMENT_IMAGES.albumConference,
      DEPARTMENT_IMAGES.pacuCare,
      DEPARTMENT_IMAGES.albumWellness,
    ],
    photographer: 'หน่วยโสตทัศนูปกรณ์ โรงพยาบาลสุรินทร์',
    isPinned: true,
    isPublished: true,
    authorUid: 'system',
    authorName: 'คณะกรรมการวิชาการกลุ่มงาน',
  },
  {
    albumId: 'alb_2569_world_anesthesia_day',
    title: 'กิจกรรมรณรงค์วันวิสัญญีสากลและให้ความรู้ประชาชนก่อนเข้ารับการผ่าตัด',
    category: 'outreach',
    eventDate: '2026-10-16',
    description:
      'บุคลากรกลุ่มงานวิสัญญีวิทยาจัดนิทรรศการให้ความรู้ความเข้าใจเรื่องการระงับความรู้สึก การงดน้ำงดอาหารก่อนผ่าตัด และการดูแลความปวดหลังผ่าตัดแก่ผู้ป่วยและญาติ ณ อาคารผู้ป่วยนอก',
    imageUrl: DEPARTMENT_IMAGES.albumOutreach,
    galleryImages: [
      DEPARTMENT_IMAGES.albumOutreach,
      DEPARTMENT_IMAGES.heroOr,
      DEPARTMENT_IMAGES.clinicalTeam,
    ],
    photographer: 'งานประชาสัมพันธ์กลุ่มงานวิสัญญี',
    isPinned: false,
    isPublished: true,
    authorUid: 'system',
    authorName: 'งานการพยาบาลวิสัญญี',
  },
  {
    albumId: 'alb_2569_team_wellness',
    title: 'กิจกรรมสร้างเสริมความผูกพันองค์กรและเชิดชูเกียรติบุคลากรกลุ่มงานวิสัญญีวิทยา',
    category: 'wellness',
    eventDate: '2026-09-28',
    description:
      'คณะวิสัญญีแพทย์ พยาบาลวิสัญญี และเจ้าหน้าที่สนับสนุนร่วมกิจกรรมสานสัมพันธ์ แลกเปลี่ยนกำลังใจในการปฏิบัติงานดูแลผู้ป่วยห้องผ่าตัดและห้องพักฟื้นตลอด 24 ชั่วโมงอย่างอบอุ่น',
    imageUrl: DEPARTMENT_IMAGES.albumWellness,
    galleryImages: [
      DEPARTMENT_IMAGES.albumWellness,
      DEPARTMENT_IMAGES.albumConference,
      DEPARTMENT_IMAGES.albumOutreach,
    ],
    photographer: 'ทีมสวัสดิการกลุ่มงานวิสัญญีวิทยา',
    isPinned: false,
    isPublished: true,
    authorUid: 'system',
    authorName: 'งานบริหารทั่วไปและทรัพยากรบุคคล',
  },
];
