import type {
  ActivityAlbumItem,
  Announcement,
  WebsiteContentConfig,
  WebsitePublicStaffMember,
} from '../types/anesthesiology';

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
    type: 'ลาป่วย',
    civilServant: 'ไม่เกิน 60 วันทำการ/ปี (ขยายได้อีก 60 วัน รวมสูงสุด 120 วัน)',
    govEmployee: 'เท่าที่ป่วยจริง ได้รับค่าจ้างปีละไม่เกิน 45 วันทำการ',
    note: 'ตั้งแต่ 3 วันทำการขึ้นไปต้อง/อาจต้องมีใบรับรองแพทย์ (พกส. ส่วนที่เกิน 45 วันพิจารณาเงินทดแทนประกันสังคมตามเกณฑ์)',
  },
  {
    type: 'ลากิจส่วนตัว',
    civilServant: 'ปีแรกไม่เกิน 15 วันทำการ · ปีต่อไปไม่เกิน 45 วันทำการ/ปี',
    govEmployee: 'ไม่เกิน 15 วันทำการ/ปี (ปีแรกมีสิทธิรับค่าจ้างไม่เกิน 5 วันทำการ)',
    note: 'ข้าราชการลาเลี้ยงดูบุตรต่อเนื่องจากลาคลอดได้ไม่เกิน 150 วันทำการ (ไม่รับเงินเดือน)',
  },
  {
    type: 'ลาพักผ่อนประจำปี',
    civilServant: '10 วันทำการ/ปี (อายุงาน < 6 เดือนไม่มีสิทธิ; สะสมรวมไม่เกิน 20 หรือ 30 วัน หาก ≥ 10 ปี)',
    govEmployee: '10 วันทำการ/ปี (ปีแรก < 5 เดือนมักยังไม่มีสิทธิ; สะสมรวมไม่เกิน 15 วันทำการ)',
    note: 'พกส. ยกเว้นพื้นที่พิเศษตามระเบียบ · ควรยื่นล่วงหน้าเพื่อจัดสรรเวรห้องผ่าตัดอย่างเหมาะสม',
  },
  {
    type: 'ลาคลอดบุตร',
    civilServant: '90 วัน / ครั้ง (ได้รับเงินเดือน)',
    govEmployee: 'รวม 90 วัน (รับค่าจ้างหน่วยงานตามประกาศ เช่น 45–50 วัน ร่วมกับประกันสังคม)',
    note: 'ข้าราชการสามารถขอลาเลี้ยงดูบุตรต่อเนื่องได้ไม่เกิน 150 วันทำการ (ไม่ได้รับเงินเดือน)',
  },
  {
    type: 'ลาไปช่วยเหลือภริยาที่คลอดบุตร',
    civilServant: 'ไม่เกิน 15 วันทำการ',
    govEmployee: 'ติดต่อกันไม่เกิน 15 วันทำการ ต่อการคลอด 1 ครั้ง',
    note: 'ต้องยื่นและใช้สิทธิภายในกรอบระยะเวลาหลังภริยาคลอดบุตรตามที่ระเบียบ/ประกาศกำหนด',
  },
  {
    type: 'ลาอุปสมบท หรือประกอบพิธีฮัจญ์',
    civilServant: 'ไม่เกิน 120 วัน (ต้องรับราชการมาแล้วไม่น้อยกว่า 12 เดือน)',
    govEmployee: 'ไม่เกิน 120 วัน (1 ครั้งตลอดอายุการเป็นพนักงาน · ทำงานต่อเนื่อง ≥ 4 ปี)',
    note: 'ยื่นคำขอพร้อมเอกสารประกอบล่วงหน้าตามกำหนดเวลาของทางราชการ',
  },
  {
    type: 'ลาศึกษาต่อ / ฝึกอบรมในประเทศ',
    civilServant: 'ตามระยะเวลาโครงการ/หลักสูตรที่ได้รับอนุมัติ',
    govEmployee: 'ไม่เกิน 2 ปี (ตามเงื่อนไขอายุงานและสัญญาจ้าง)',
    note: 'แนบหนังสือตอบรับ/เชิญประชุมวิชาการหรือสัญญาการศึกษาต่อประกอบคำขอ',
  },
  {
    type: 'ลาตรวจเลือก / เตรียมพล',
    civilServant: 'ตามหมายเรียกของทางราชการ',
    govEmployee: 'ตามหมายเรียกของทางราชการ',
    note: 'แนบสำเนาหมายเรียกหรือคำสั่งทางราชการประกอบการยื่นลา',
  },
  {
    type: 'ลาติดตามคู่สมรส',
    civilServant: 'ไม่เกิน 2 ปี (ขยายได้รวมไม่เกิน 4 ปี)',
    govEmployee: 'ไม่ครอบคลุมตามสิทธิหลักของ พกส. (พิจารณาตามสัญญาจ้าง/คำสั่ง)',
    note: 'สำหรับข้าราชการที่คู่สมรสไปปฏิบัติหน้าที่ราชการในต่างประเทศ',
  },
  {
    type: 'ลาไปฟื้นฟูสมรรถภาพด้านอาชีพ',
    civilServant: 'ไม่เกิน 12 เดือน',
    govEmployee: 'พิจารณาตามสิทธิประกันสังคม/กองทุนเงินทดแทนและระเบียบที่เกี่ยวข้อง',
    note: 'สำหรับกรณีได้รับอันตรายหรือเจ็บป่วยเนื่องจากการปฏิบัติหน้าที่ราชการ',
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

function inferStaffCategory(unit: string): 'physician' | 'nurse' | 'support' {
  if (unit.includes('วิสัญญีแพทย์')) return 'physician';
  if (unit.includes('พยาบาล') || unit.includes('PACU')) return 'nurse';
  return 'support';
}

const DEFAULT_PUBLIC_STAFF_MEMBERS: WebsitePublicStaffMember[] = PUBLIC_ROSTER_HIGHLIGHTS.map((m) => ({
  id: m.id,
  name: m.name,
  position: m.position,
  unit: m.unit,
  specialty: m.specialty,
  category: inferStaffCategory(m.unit),
  photoUrl: '',
}));

export const DEFAULT_WEBSITE_CONTENT_CONFIG: WebsiteContentConfig = {
  hero: {
    eyebrow: 'โรงพยาบาลสุรินทร์ · สำนักงานปลัดกระทรวงสาธารณสุข · จังหวัดสุรินทร์',
    title: 'กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์',
    description:
      'ยกระดับมาตรฐานความปลอดภัยระยะผ่าตัดควบคู่ระบบบริหารทรัพยากรบุคคลดิจิทัล แสดงรายชื่อผู้จองวันลารายวัน คำนวณวันหยุดราชการอัตโนมัติ แจ้งข่าวสาร LINE/อีเมล และอัลบั้มภาพกิจกรรมหน่วยงาน',
    imageUrl: '',
    overlayTag: 'ศูนย์ผ่าตัดและวิสัญญีวิทยาตติยภูมิ · อาคารศัลยกรรม',
    overlayCaption:
      'เฝ้าระวังความปลอดภัยผู้ป่วยระยะผ่าตัดตลอด 24 ชั่วโมง พร้อมระบบจัดเวรและบริหารวันลาแบบเรียลไทม์',
    stats: [
      { label: 'ห้องผ่าตัดหลักที่รองรับ', value: '14 ห้อง', sub: 'ศัลยกรรมทั่วไปและเฉพาะทาง', accent: false },
      { label: 'บริการวิสัญญีฉุกเฉิน', value: '24 ชม.', sub: 'เวรแพทย์และพยาบาลวิสัญญี', accent: false },
      { label: 'หน่วยบริบาลหลังผ่าตัด PACU', value: '12 เตียง', sub: 'เฝ้าระวังสัญญาณชีพต่อเนื่อง', accent: false },
      { label: 'ระบบบริหารวันลาคลาวด์', value: 'ครบวงจร', sub: 'ใบลาราชการ · รายชื่อรายวัน · LINE', accent: true },
    ],
  },
  bento: {
    sectionEyebrow: 'บริการดิจิทัลสำหรับบุคลากรและประชาชน',
    sectionTitle: 'ศูนย์รวมระบบงานภาครัฐสมัยใหม่',
    primaryTag: 'Smart Leave & Daily Colleague Roster',
    primaryTitle: 'ยื่นใบลา ดูรายชื่อผู้จองวันลารายวัน แนบหลักฐาน และพิมพ์ใบลาราชการในที่เดียว',
    primaryDescription:
      'รองรับการเข้าสู่ระบบด้วย Username/Password รายบุคคลและบัญชี Google คำนวณหักวันหยุดราชการอัตโนมัติ แสดงรายชื่อผู้ลาในปฏิทินรายวัน (สูงสุด 3 คน/วัน) พร้อมแจ้งเตือน Email & LINE',
    primaryCtaLabel: 'เปิดระบบจองวันลา',
    secondaryTag: 'ข่าวประชาสัมพันธ์ ธรรมาภิบาล (ITA) และระเบียบราชการ',
    secondaryTitle: 'ประกาศคำสั่ง คู่มือ SOP และข่าวสารกลุ่มงาน',
    secondaryDescription:
      'อัปเดตข่าวประชาสัมพันธ์ หนังสือเวียน มาตรฐาน Difficult Airway ตารางสรุปสิทธิการลา และกล่องรับฟังความคิดเห็น ITA พร้อมระบบแจ้งเตือนข่าวสารทันที',
    secondaryCtaLabel: 'เปิดหน้าอัปเดตข่าวประชาสัมพันธ์และ ITA',
  },
  stagesSectionEyebrow: 'มาตรฐานการบริบาลผู้ป่วยระยะผ่าตัด',
  stagesSectionTitle: '4 ขั้นตอนการดูแลผู้ป่วยทางวิสัญญี',
  stages: [
    {
      id: 'pac',
      step: '01',
      title: 'ประเมินก่อนผ่าตัด (PAC)',
      detail:
        'ซักประวัติโรคประจำตัว การแพ้ยา และประเมินทางเดินหายใจโดยวิสัญญีแพทย์ เพื่อเลือกวิธีระงับความรู้สึกที่ปลอดภัยที่สุดสำหรับผู้ป่วยแต่ละราย',
      highlight: 'อาคารผู้ป่วยนอก · จันทร์–ศุกร์ 08:30–16:00 น.',
      iconKey: 'stethoscope',
    },
    {
      id: 'prep',
      step: '02',
      title: 'ตรวจสอบความปลอดภัยก่อนเริ่ม',
      detail:
        'ทีมวิสัญญีตรวจสอบเครื่องดมยาสลบ เครื่องเฝ้าระวังสัญญาณชีพ ยาช่วยชีวิต และปฏิบัติตาม Surgical Safety Checklist ก่อนนำผู้ป่วยเข้าห้องผ่าตัด',
      highlight: 'มาตรฐานความปลอดภัยห้องผ่าตัด HA / WHO',
      iconKey: 'shield',
    },
    {
      id: 'intraop',
      step: '03',
      title: 'ระงับความรู้สึกตลอดการผ่าตัด',
      detail:
        'ดูแลระดับความรู้สึกตัว การหายใจ ระบบไหลเวียนโลหิต และสมดุลสารน้ำอย่างต่อเนื่องแบบวินาทีต่อวินาทีโดยวิสัญญีแพทย์และพยาบาลวิสัญญี',
      highlight: 'ห้องผ่าตัดหลัก 14 ห้อง · ฉุกเฉิน 24 ชั่วโมง',
      iconKey: 'activity',
    },
    {
      id: 'pacu',
      step: '04',
      title: 'ฟื้นตัวและระงับปวด (PACU)',
      detail:
        'บริบาลผู้ป่วยหลังผ่าตัดจนฟื้นตัวดี สัญญาณชีพคงที่ ควบคุมอาการปวดด้วยทีม Acute Pain Service ก่อนส่งกลับหอผู้ป่วยอย่างปลอดภัย',
      highlight: 'หน่วย PACU 12 เตียง · ติดตามความปวดต่อเนื่อง',
      iconKey: 'heart',
    },
  ],
  servicesSectionEyebrow: 'ขอบเขตการให้บริการทางคลินิก',
  servicesSectionTitle: 'ภารกิจบริการวิสัญญีวิทยาครบวงจร',
  services: CLINICAL_SERVICES,
  about: {
    eyebrow: 'ข้อมูลหน่วยงานภาครัฐ · โรงพยาบาลสุรินทร์',
    title: 'เกี่ยวกับกลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์',
    summary:
      'กลุ่มงานวิสัญญีวิทยาเป็นหน่วยงานหลักด้านการระงับความรู้สึก การดูแลผู้ป่วยระยะวิกฤตในห้องผ่าตัด และการจัดการความปวดของโรงพยาบาลสุรินทร์ ซึ่งเป็นโรงพยาบาลศูนย์ประจำจังหวัดในสังกัดกระทรวงสาธารณสุข ให้บริการประชาชนในจังหวัดสุรินทร์และพื้นที่ใกล้เคียงด้วยมาตรฐานความปลอดภัยทางวิสัญญีระดับตติยภูมิ',
    chiefImageUrl: '',
    chiefRoleLabel: 'หัวหน้ากลุ่มงานวิสัญญีวิทยา',
    chiefName: 'นพ.สมชาย ประเสริฐ',
    chiefPosition: 'นายแพทย์เชี่ยวชาญ ด้านวิสัญญีวิทยา',
    chiefQuote:
      '“ความปลอดภัยของผู้ป่วยในทุกวินาทีของการผ่าตัดเริ่มต้นจากความพร้อมของทีมวิสัญญี การบริหารจัดการกำลังคน วันลา และตารางเวรอย่างโปร่งใสและเป็นธรรม จึงเป็นรากฐานสำคัญขององค์กรสาธารณสุขสมัยใหม่”',
    vision:
      'เป็นกลุ่มงานวิสัญญีวิทยาชั้นนำระดับเขตสุขภาพที่ให้บริการด้วยมาตรฐานความปลอดภัยสากล มีระบบบริหารทรัพยากรบุคคลดิจิทัลที่คล่องตัวและโปร่งใส',
    missions: [
      '01. ให้บริการระงับความรู้สึกและบริบาลผู้ป่วยก่อน-ระหว่าง-หลังผ่าตัดอย่างปลอดภัยไร้ภาวะแทรกซ้อนที่ป้องกันได้',
      '02. พัฒนาศักยภาพแพทย์และพยาบาลวิสัญญีอย่างต่อเนื่อง พร้อมบริหารจัดการสวัสดิการและวันลาอย่างเป็นธรรม',
      '03. ยกระดับการสื่อสารและระบบสารสนเทศภาครัฐตามแนวทางโรงพยาบาลคุณธรรมและความโปร่งใส (ITA)',
    ],
    unitsSectionTitle: 'โครงสร้างการบริหารงานกลุ่มงานวิสัญญีวิทยา',
    unitsSectionSubtitle:
      'แบ่งสายการบังคับบัญชาและการจัดสรรเวรปฏิบัติงานออกเป็น 4 หน่วยงานหลักภายใต้ผู้อำนวยการโรงพยาบาลสุรินทร์',
    units: [
      {
        num: 'งานที่ 01',
        title: 'หน่วยวิสัญญีแพทย์',
        desc: 'ตรวจประเมินผู้ป่วยก่อนผ่าตัด วางแผนระงับความรู้สึก และกำกับดูแลภาวะวิกฤตในห้องผ่าตัด',
      },
      {
        num: 'งานที่ 02',
        title: 'งานการพยาบาลวิสัญญี',
        desc: 'ปฏิบัติการพยาบาลวิสัญญีร่วมกับวิสัญญีแพทย์ เตรียมเครื่องมือ ยา และเฝ้าระวังผู้ป่วยตลอดการผ่าตัด',
      },
      {
        num: 'งานที่ 03',
        title: 'หน่วยดูแลหลังผ่าตัดและระงับปวด',
        desc: 'บริหารจัดการเตียงพักฟื้น PACU คลินิก PAC และติดตามการระงับปวดเฉียบพลันในหอผู้ป่วย',
      },
      {
        num: 'งานที่ 04',
        title: 'งานบริหารทั่วไปและ HR กลุ่มงาน',
        desc: 'บริหารทะเบียนประวัติ วันลาคงเหลือ ตารางเวร หนังสือเวียนราชการ และการประเมินความโปร่งใส ITA',
      },
    ],
  },
  staffShowcase: {
    banner1ImageUrl: '',
    banner1Label: 'ทีมสหสาขาวิชาชีพวิสัญญีวิทยา',
    banner2ImageUrl: '',
    banner2Label: 'หน่วยบริบาลหลังผ่าตัดและระงับปวด (PACU)',
    rosterTitle: 'ทำเนียบบุคลากรและหัวหน้าสายงาน',
    rosterSubtitle: 'รายชื่อผู้รับผิดชอบหลักในแต่ละหน่วยบริการของกลุ่มงานวิสัญญีวิทยา',
    members: DEFAULT_PUBLIC_STAFF_MEMBERS,
  },
  leavePoliciesTitle: 'สรุปสิทธิวันลาประจำปีตามประเภทบุคลากร',
  leavePoliciesSubtitle: 'ระเบียบสำนักนายกรัฐมนตรีว่าด้วยการลาของข้าราชการและบุคลากรสาธารณสุข',
  leavePolicies: GOVERNMENT_LEAVE_POLICIES,
  contact: {
    addressTitle: 'ที่ตั้งหน่วยงาน',
    addressDetail:
      'กลุ่มงานวิสัญญีวิทยา อาคารศัลยกรรมและห้องผ่าตัด โรงพยาบาลสุรินทร์ เลขที่ 68 ถ.หลักเมือง ต.ในเมือง อ.เมือง จ.สุรินทร์ 32000',
    phoneTitle: 'โทรศัพท์ประสานงาน',
    phoneDetail: '044-511-757 ต่อห้องผ่าตัด / วิสัญญี (ในเวลาราชการ 08:30–16:30 น.)',
    infoTitle: 'ช่องทางสารสนเทศและคุ้มครองข้อมูล',
    infoDetail: 'ระบบจัดเก็บข้อมูลบน Google Cloud Firestore เข้ารหัสปลอดภัยตามมาตรฐาน',
    infoBadge: 'Cloud Security Verified',
  },
  hiddenDefaultAnnouncementIds: [],
  hiddenDefaultAlbumIds: [],
  updatedByName: 'กลุ่มงานวิสัญญีวิทยา โรงพยาบาลสุรินทร์',
};

export function mergeWebsiteContentConfig(
  partial?: Partial<WebsiteContentConfig> | null
): WebsiteContentConfig {
  const def = DEFAULT_WEBSITE_CONTENT_CONFIG;
  if (!partial) return def;
  return {
    ...def,
    ...partial,
    hero: {
      ...def.hero,
      ...(partial.hero || {}),
      stats: Array.isArray(partial.hero?.stats) ? partial.hero.stats : def.hero.stats,
    },
    bento: {
      ...def.bento,
      ...(partial.bento || {}),
    },
    stages: Array.isArray(partial.stages) ? partial.stages : def.stages,
    services: Array.isArray(partial.services) ? partial.services : def.services,
    about: {
      ...def.about,
      ...(partial.about || {}),
      missions: Array.isArray(partial.about?.missions) ? partial.about.missions : def.about.missions,
      units: Array.isArray(partial.about?.units) ? partial.about.units : def.about.units,
    },
    staffShowcase: {
      ...def.staffShowcase,
      ...(partial.staffShowcase || {}),
      members: Array.isArray(partial.staffShowcase?.members)
        ? partial.staffShowcase.members
        : def.staffShowcase.members,
    },
    leavePolicies: Array.isArray(partial.leavePolicies)
      ? partial.leavePolicies
      : def.leavePolicies,
    contact: {
      ...def.contact,
      ...(partial.contact || {}),
    },
    hiddenDefaultAnnouncementIds: Array.isArray(partial.hiddenDefaultAnnouncementIds)
      ? partial.hiddenDefaultAnnouncementIds
      : [],
    hiddenDefaultAlbumIds: Array.isArray(partial.hiddenDefaultAlbumIds)
      ? partial.hiddenDefaultAlbumIds
      : [],
  };
}
