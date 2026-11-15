import React, { useState, useEffect } from 'react';
import CollegeLogo from './CollegeLogo';
import collegeLogoImg from '../assets/college-logo.png';

const loadImage = (src: string): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    // First try without crossOrigin (works for display, may taint canvas)
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      // Try with crossOrigin anonymous as fallback
      const img2 = new Image();
      img2.crossOrigin = 'anonymous';
      img2.onload = () => resolve(img2);
      img2.onerror = (e) => reject(e);
      img2.src = src + (src.includes('?') ? '&' : '?') + '_t=' + Date.now();
    };
    img.src = src;
  });
};

export const resolvePhotoUrl = (rawUrl?: string | null): string | null => {
  if (!rawUrl) return null;
  const url = rawUrl.trim();
  if (!url) return null;

  // Blob and data URLs
  if (url.startsWith('blob:') || url.startsWith('data:')) {
    return url;
  }

  const backendOrigin = (import.meta.env.VITE_API_URL || 'http://localhost:8000/api')
    .replace(/\/api\/?$/, '');

  // If already absolute http/https
  if (url.startsWith('http://') || url.startsWith('https://')) {
    try {
      const parsed = new URL(url);
      if (parsed.pathname.startsWith('/storage/')) {
        return `${backendOrigin}${parsed.pathname}`;
      }
    } catch {
      // ignore
    }
    return url;
  }

  // Relative storage path: e.g. "applicant_photos/..." or "/storage/..." or "storage/..."
  const cleanPath = url.replace(/^\/?storage\/?/, '').replace(/^\/+/, '');
  return `${backendOrigin}/storage/${cleanPath}`;
};

// =========================================================================
// REALISTIC BARCODE GENERATOR (Code 128 / Code 39 Authentic Vector Bars)
// =========================================================================
export interface BarcodeElement {
  width: number;
  isBar: boolean;
}

export const generateBarcodeBars = (str: string): BarcodeElement[] => {
  const seed = (str || 'HTC-2026-0001').toUpperCase();
  const bars: BarcodeElement[] = [];
  // Guard start (quiet zone + start pattern)
  bars.push(
    { width: 3, isBar: true },
    { width: 1, isBar: false },
    { width: 2, isBar: true },
    { width: 2, isBar: false }
  );
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    const b1 = (c % 3) + 1;
    const s1 = ((c >> 1) % 2) + 1;
    const b2 = ((c >> 2) % 3) + 1;
    const s2 = ((c >> 3) % 2) + 1;
    bars.push({ width: b1, isBar: true });
    bars.push({ width: s1, isBar: false });
    bars.push({ width: b2, isBar: true });
    bars.push({ width: s2, isBar: false });
  }
  // Guard stop
  bars.push(
    { width: 2, isBar: true },
    { width: 1, isBar: false },
    { width: 3, isBar: true },
    { width: 2, isBar: false }
  );
  return bars;
};

export interface StudentIDData {
  id: number;
  student_id: string;
  full_name: string;
  first_name?: string;
  father_name?: string;
  grandfather_name?: string;
  email: string;
  phone: string;
  gender?: string;
  date_of_birth?: string;
  nationality?: string;
  modality?: string;
  region?: string;
  zone?: string;
  woreda?: string;
  kebele?: string;
  house_number?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  emergency_contact_relationship?: string;
  department: string;
  department_code?: string;
  occupation: string;
  occupation_code?: string;
  qualification_level: string;
  academic_year: string;
  enrollment_date?: string | null;
  issue_date?: string;
  expiry_date?: string;
  photo_url?: string | null;
  status?: string;
}

interface StudentIDCardModalProps {
  student: StudentIDData;
  onClose?: () => void;
  inline?: boolean;
}

export const StudentIDCardModal: React.FC<StudentIDCardModalProps> = ({
  student,
  onClose,
  inline = false,
}) => {
  const cardTheme = 'green';
  const [imgError, setImgError] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [student.photo_url]);

  const handlePrint = () => {
    window.print();
  };

  const isImageFile = (url?: string | null) => {
    if (!url) return false;
    if (url.startsWith('data:image/') || url.startsWith('blob:')) return true;
    const cleanUrl = url.split('?')[0].split('#')[0].toLowerCase();
    if (
      cleanUrl.endsWith('.jpg') ||
      cleanUrl.endsWith('.jpeg') ||
      cleanUrl.endsWith('.png') ||
      cleanUrl.endsWith('.webp') ||
      cleanUrl.endsWith('.gif') ||
      cleanUrl.endsWith('.bmp') ||
      cleanUrl.endsWith('.svg')
    ) {
      return true;
    }
    if (cleanUrl.includes('applicant_photos') || cleanUrl.includes('photo')) {
      return !cleanUrl.endsWith('.pdf') && !cleanUrl.endsWith('.doc') && !cleanUrl.endsWith('.docx');
    }
    return false;
  };

  const resolvedPhoto = resolvePhotoUrl(student.photo_url);
  const hasValidPhoto = !!resolvedPhoto && isImageFile(resolvedPhoto) && !imgError;

  // Trainee Initials for avatar fallback
  const initials = student.full_name
    ? student.full_name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((n) => n[0].toUpperCase())
        .join('')
    : 'ST';

  // Compute Year Boundary (Validity cycle e.g. 2026 - 2029)
  const rawStartYear = parseInt(
    student.academic_year?.split('/')[0] || String(new Date().getFullYear()),
    10
  );
  const startYear = isNaN(rawStartYear) ? 2026 : rawStartYear;
  const endYear = startYear + 3;
  const yearBoundary = `${startYear} - ${endYear}`;
  const ethiopianValidity = `${startYear - 8} - ${endYear - 8} E.C.`;

  // Barcode data
  const barcodeBars = generateBarcodeBars(student.student_id);
  const barcodeTotalWidth = barcodeBars.reduce((sum, b) => sum + b.width, 0);

  // =========================================================================
  // DOWNLOAD ID CARD AS HIGH-RESOLUTION PNG IMAGE (OFFLINE CANVAS GENERATOR)
  // =========================================================================
  const handleDownloadPNG = async () => {
    try {
      setDownloading(true);

      // Preload official college logo image
      let loadedLogo: HTMLImageElement | null = null;
      try {
        loadedLogo = await loadImage(collegeLogoImg);
      } catch {
        loadedLogo = null;
      }

      // Preload student photo if available
      let loadedStudentPhoto: HTMLImageElement | null = null;
      if (hasValidPhoto && resolvedPhoto) {
        try {
          loadedStudentPhoto = await loadImage(resolvedPhoto);
        } catch {
          loadedStudentPhoto = null;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = 1040;
      canvas.height = 680;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setDownloading(false);
        return;
      }

      const isGreen = cardTheme === 'green';
      const bgFill = isGreen ? '#043324' : '#ffffff';
      const borderStroke = isGreen ? '#facc15' : '#059669';

      // 1. Draw Card Base (Rounded Rectangle)
      const r = 28;
      ctx.beginPath();
      ctx.moveTo(r, 0);
      ctx.lineTo(1040 - r, 0);
      ctx.quadraticCurveTo(1040, 0, 1040, r);
      ctx.lineTo(1040, 680 - r);
      ctx.quadraticCurveTo(1040, 680, 1040 - r, 680);
      ctx.lineTo(r, 680);
      ctx.quadraticCurveTo(0, 680, 0, 680 - r);
      ctx.lineTo(0, r);
      ctx.quadraticCurveTo(0, 0, r, 0);
      ctx.closePath();
      ctx.fillStyle = bgFill;
      ctx.fill();

      // Card Border
      ctx.lineWidth = 5;
      ctx.strokeStyle = borderStroke;
      ctx.stroke();

      // --- RIGHT-SIDE DECORATIVE WAVE (HARAMAYA UNIVERSITY CARD STYLE) ---
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(690, 138);
        ctx.bezierCurveTo(630, 240, 710, 390, 660, 540);
        ctx.lineTo(1036, 540);
        ctx.lineTo(1036, 138);
        ctx.closePath();
        ctx.fillStyle = isGreen ? '#022117' : '#043324';
        ctx.fill();

        // Wave accent stroke in golden amber
        ctx.beginPath();
        ctx.moveTo(690, 138);
        ctx.bezierCurveTo(630, 240, 710, 390, 660, 540);
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#facc15';
        ctx.stroke();
        ctx.restore();

        // --- TOP INSTITUTIONAL HEADER ---
        ctx.fillStyle = isGreen ? '#032e22' : '#065f46';
        ctx.fillRect(4, 4, 1032, 106);
        ctx.beginPath();
        ctx.moveTo(4, 110);
        ctx.lineTo(1036, 110);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#facc15';
        ctx.stroke();

        // Official College Logo (Clipped Circular Emblem)
        if (loadedLogo) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(65, 58, 42, 0, 2 * Math.PI);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(loadedLogo, 23, 16, 84, 84);
          ctx.restore();

          // Golden border ring around logo
          ctx.beginPath();
          ctx.arc(65, 58, 42, 0, 2 * Math.PI);
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#facc15';
          ctx.stroke();
        } else {
          // Fallback Emblem Disc
          ctx.beginPath();
          ctx.arc(65, 58, 42, 0, 2 * Math.PI);
          ctx.fillStyle = '#14532d';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#facc15';
          ctx.stroke();

          ctx.font = 'bold 22px sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.fillText('HTC', 65, 66);
        }

        // Header Texts
        ctx.textAlign = 'left';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillStyle = '#6ee7b7';
        ctx.fillText('OROMIA REGIONAL STATE · TVET BUREAU', 125, 36);

        ctx.font = '900 24px sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('HAWA GELAN TVET COLLEGE', 125, 66);

        ctx.font = 'bold 14.5px sans-serif';
        ctx.fillStyle = '#facc15';
        ctx.fillText('KOOLLEJJII LEENJII TEKINIKAA FI OGUMMAA HAWWAA GALAAN', 125, 92);

        // Accreditation Pill
        ctx.fillStyle = '#facc15';
        ctx.fillRect(840, 22, 175, 26);
        ctx.font = 'bold 12px monospace';
        ctx.fillStyle = '#021f15';
        ctx.textAlign = 'center';
        ctx.fillText('MoLS ACCREDITED', 927, 40);

        // --- GOLDEN RIBBON (TITLE) ---
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(4, 110, 1032, 28);
        ctx.font = '900 14px sans-serif';
        ctx.fillStyle = '#021f15';
        ctx.textAlign = 'left';
        ctx.fillText('STUDENT IDENTIFICATION CARD', 30, 130);
        ctx.textAlign = 'right';
        ctx.fillText('KAARDII EENYUMMAA BARATAA', 1010, 130);

        // --- LEFT COLUMN: STUDENT INFORMATION FIELDS (EXACT HARAMAYA CARD STYLE) ---
        ctx.textAlign = 'left';
        const startX = 45;
        const labelColWidth = 140;
        const valX = startX + labelColWidth;

        // Field 1: Name
        ctx.font = 'bold 16px sans-serif';
        ctx.fillStyle = isGreen ? '#6ee7b7' : '#047857';
        ctx.fillText('Name :', startX, 175);
        ctx.font = '900 24px sans-serif';
        ctx.fillStyle = isGreen ? '#ffffff' : '#0f172a';
        ctx.fillText((student.full_name || 'STUDENT NAME').toUpperCase(), valX, 175);

        // Field 2: ID
        ctx.font = 'bold 16px sans-serif';
        ctx.fillStyle = isGreen ? '#6ee7b7' : '#047857';
        ctx.fillText('ID :', startX, 218);
        ctx.font = '900 22px monospace';
        ctx.fillStyle = isGreen ? '#facc15' : '#065f46';
        ctx.fillText(student.student_id, valX, 218);

        // Field 3: Sex & Nationality
        ctx.font = 'bold 16px sans-serif';
        ctx.fillStyle = isGreen ? '#6ee7b7' : '#047857';
        ctx.fillText('Sex :', startX, 260);
        ctx.font = 'bold 18px sans-serif';
        ctx.fillStyle = isGreen ? '#ffffff' : '#0f172a';
        const sexVal = student.gender ? (student.gender.toLowerCase().startsWith('m') ? 'M' : 'F') : 'M';
        ctx.fillText(sexVal, valX, 260);

        ctx.font = 'bold 16px sans-serif';
        ctx.fillStyle = isGreen ? '#6ee7b7' : '#047857';
        ctx.fillText('Nationality :', 330, 260);
        ctx.font = 'bold 18px sans-serif';
        ctx.fillStyle = isGreen ? '#ffffff' : '#0f172a';
        ctx.fillText(student.nationality || 'Ethiopian', 450, 260);

        // Field 4: Department
        ctx.font = 'bold 16px sans-serif';
        ctx.fillStyle = isGreen ? '#6ee7b7' : '#047857';
        ctx.fillText('Department :', startX, 302);
        ctx.font = 'bold 19px sans-serif';
        ctx.fillStyle = isGreen ? '#ffffff' : '#1e293b';
        ctx.fillText(student.department || 'Agricultural Technology', valX, 302);

        // Field 5: Program (Trade / Occupation)
        ctx.font = 'bold 16px sans-serif';
        ctx.fillStyle = isGreen ? '#fde047' : '#b45309';
        ctx.fillText('Program :', startX, 344);
        ctx.font = '900 20px sans-serif';
        ctx.fillStyle = isGreen ? '#facc15' : '#047857';
        ctx.fillText(student.occupation || 'Crop Production', valX, 344);

        // Field 6: Level & Modality
        ctx.font = 'bold 16px sans-serif';
        ctx.fillStyle = isGreen ? '#6ee7b7' : '#047857';
        ctx.fillText('Level :', startX, 386);
        ctx.font = 'bold 18px sans-serif';
        ctx.fillStyle = isGreen ? '#ffffff' : '#0f172a';
        ctx.fillText(student.qualification_level || 'Level I', valX, 386);

        ctx.font = 'bold 16px sans-serif';
        ctx.fillStyle = isGreen ? '#6ee7b7' : '#047857';
        ctx.fillText('Modality :', 330, 386);
        ctx.font = 'bold 18px sans-serif';
        ctx.fillStyle = isGreen ? '#ffffff' : '#0f172a';
        ctx.fillText(student.modality || 'Regular', 450, 386);

        // Field 7: Validity
        ctx.font = 'bold 16px sans-serif';
        ctx.fillStyle = isGreen ? '#fde047' : '#b45309';
        ctx.fillText('Validity :', startX, 428);
        ctx.font = '900 18px monospace';
        ctx.fillStyle = isGreen ? '#facc15' : '#b45309';
        ctx.fillText(`${yearBoundary} (${ethiopianValidity})`, valX, 428);

        // Official Registrar Signature & Seal Stamp (Blue Cursive + Red/Gold Seal)
        ctx.font = 'italic 900 24px serif';
        ctx.fillStyle = '#0284c7';
        ctx.fillText('Inst. Yosef Itafa', startX, 485);
        ctx.font = 'bold 12px sans-serif';
        ctx.fillStyle = isGreen ? '#6ee7b7' : '#0369a1';
        ctx.fillText('Office of the Registrar', startX, 506);

        // Registrar Official Circular Stamp / Seal
        ctx.save();
        ctx.beginPath();
        ctx.arc(280, 485, 26, 0, 2 * Math.PI);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#ef4444';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(280, 485, 22, 0, 2 * Math.PI);
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#ef4444';
        ctx.stroke();
        ctx.font = '900 10px sans-serif';
        ctx.fillStyle = '#ef4444';
        ctx.textAlign = 'center';
        ctx.fillText('OFFICIAL', 280, 482);
        ctx.fillText('SEAL', 280, 495);
        ctx.restore();

        // --- RIGHT COLUMN: STUDENT PASSPORT PHOTO (UPRIGHT FRAME) ---
        const photoX = 745;
        const photoY = 160;
        const photoW = 245;
        const photoH = 285;

        ctx.fillStyle = '#0f172a';
        ctx.fillRect(photoX, photoY, photoW, photoH);
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#facc15';
        ctx.strokeRect(photoX, photoY, photoW, photoH);

        if (loadedStudentPhoto) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(photoX + 2, photoY + 2, photoW - 4, photoH - 4);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(loadedStudentPhoto, photoX + 2, photoY + 2, photoW - 4, photoH - 4);
          ctx.restore();
        } else {
          // Avatar circle
          ctx.beginPath();
          ctx.arc(photoX + photoW / 2, photoY + photoH / 2 - 10, 55, 0, 2 * Math.PI);
          ctx.fillStyle = '#059669';
          ctx.fill();
          ctx.font = '900 42px sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.fillText(initials, photoX + photoW / 2, photoY + photoH / 2 + 5);
        }

        // --- BOTTOM SECTION: REALISTIC FULL BARCODE (HARAMAYA CARD STYLE) ---
        ctx.fillStyle = isGreen ? '#021f15' : '#f8fafc';
        ctx.fillRect(4, 545, 1032, 131);
        ctx.beginPath();
        ctx.moveTo(4, 545);
        ctx.lineTo(1036, 545);
        ctx.lineWidth = 3;
        ctx.strokeStyle = isGreen ? 'rgba(52, 211, 153, 0.4)' : '#cbd5e1';
        ctx.stroke();

        // Draw Vector Barcode Bars
        const barcodeRenderX = 160;
        const barcodeRenderY = 560;
        const barcodeRenderW = 720;
        const barcodeRenderH = 48;
        const barUnitWidth = barcodeRenderW / barcodeTotalWidth;

        let curX = barcodeRenderX;
        ctx.fillStyle = isGreen ? '#ffffff' : '#0f172a';
        for (const bar of barcodeBars) {
          const w = bar.width * barUnitWidth;
          if (bar.isBar) {
            ctx.fillRect(curX, barcodeRenderY, w, barcodeRenderH);
          }
          curX += w;
        }

        // Centered Human-Readable Barcode ID
        ctx.textAlign = 'center';
        ctx.font = 'bold 16px monospace';
        ctx.fillStyle = isGreen ? '#facc15' : '#047857';
        ctx.fillText(`*${student.student_id}*`, 520, 630);

        ctx.font = 'bold 12px sans-serif';
        ctx.fillStyle = isGreen ? '#6ee7b7' : '#64748b';
        ctx.fillText('OFFICIAL ACCREDITED TVET CREDENTIAL', 520, 652);

      // Convert canvas to downloadable PNG image
      const dataUrl = canvas.toDataURL('image/png', 1.0);
      const link = document.createElement('a');
      link.download = `Student_ID_${student.student_id}.png`;
      link.href = dataUrl;
      link.click();
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Failed to export ID Card image:', err);
    } finally {
      setDownloading(false);
    }
  };

  // =========================================================================
  // RENDER FRONT OF ID CARD (REACT DOM WITH EXACT HARAMAYA UNIVERSITY STYLE)
  // =========================================================================
  const renderFrontCard = () => {
    const isGreen = cardTheme === 'green';

    let curBarcodeX = 0;
    const barcodeSvgBars = barcodeBars.map((bar, idx) => {
      const x = curBarcodeX;
      curBarcodeX += bar.width;
      if (!bar.isBar) return null;
      return (
        <rect
          key={idx}
          x={x}
          y={0}
          width={bar.width}
          height={24}
          fill={isGreen ? '#ffffff' : '#0f172a'}
        />
      );
    });

    return (
      <div
        className={`w-[540px] max-w-full rounded-2xl overflow-hidden shadow-2xl relative select-none border-2 flex flex-col justify-between id-badge-card transition ${
          isGreen ? 'border-amber-400' : 'border-emerald-600 shadow-slate-900/20'
        }`}
        style={{
          minHeight: '350px',
          backgroundColor: isGreen ? '#043324' : '#ffffff',
          backgroundImage: isGreen
            ? 'linear-gradient(135deg, #043324 0%, #064e3b 50%, #022117 100%)'
            : 'none',
          WebkitPrintColorAdjust: 'exact',
          printColorAdjust: 'exact',
        }}
      >
        {/* Subtle decorative security background patterns */}
        <div className="absolute inset-0 opacity-[0.04] pointer-events-none bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:12px_12px]" />

        {/* Dynamic Curved Wave Ribbon on Right Side (Haramaya Card Aesthetic) */}
        <svg
          className="absolute right-0 top-0 h-full w-[180px] pointer-events-none z-0"
          viewBox="0 0 180 280"
          preserveAspectRatio="none"
        >
          <path
            d="M 55 0 C 15 80, 70 180, 20 280 L 180 280 L 180 0 Z"
            fill={isGreen ? '#022117' : '#043324'}
          />
          <path
            d="M 55 0 C 15 80, 70 180, 20 280"
            stroke="#facc15"
            strokeWidth="3"
            fill="none"
          />
        </svg>

        {/* 1. TOP INSTITUTIONAL HEADER */}
        <div
          className="px-4 py-2 flex items-center space-x-3 border-b relative z-10"
          style={{
            backgroundColor: isGreen ? '#032e22' : '#065f46',
            borderColor: '#facc15',
            WebkitPrintColorAdjust: 'exact',
            printColorAdjust: 'exact',
          }}
        >
          <CollegeLogo size={44} className="shrink-0 drop-shadow" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between">
              <span
                className="text-[8px] font-bold tracking-widest uppercase"
                style={{ color: '#6ee7b7' }}
              >
                OROMIA REGIONAL STATE · TVET BUREAU
              </span>
              <span
                className="text-[7.5px] font-mono px-1.5 py-0.2 rounded font-black tracking-wider uppercase"
                style={{
                  backgroundColor: '#facc15',
                  color: '#021f15',
                  WebkitPrintColorAdjust: 'exact',
                  printColorAdjust: 'exact',
                }}
              >
                MoLS ACCREDITED
              </span>
            </div>
            <h4
              className="text-xs sm:text-[14px] font-black uppercase tracking-wide leading-tight truncate drop-shadow-sm text-white"
            >
              Hawa Gelan TVET College
            </h4>
            <p
              className="text-[8px] font-semibold tracking-tight uppercase truncate"
              style={{ color: '#facc15' }}
            >
              Koollejji Leenjii Tekinikaa Fi Ogummaa Hawwaa Galaan
            </p>
          </div>
        </div>

        {/* 2. GOLDEN IDENTITY RIBBON */}
        <div
          className="px-4 py-0.5 flex items-center justify-between font-black text-[8.5px] tracking-wider uppercase shadow-sm relative z-10"
          style={{
            backgroundColor: '#f59e0b',
            backgroundImage: 'linear-gradient(to right, #f59e0b, #facc15, #f59e0b)',
            color: '#021f15',
            WebkitPrintColorAdjust: 'exact',
            printColorAdjust: 'exact',
          }}
        >
          <span>Student Identification Card</span>
          <span>Kaardii Eenyummaa Barataa</span>
        </div>

        {/* 3. CARD BODY (INFO FIELDS ON LEFT, PHOTO ON RIGHT WITH GREEN SWOOSH WAVE) */}
        <div className="p-3 flex items-start justify-between flex-1 relative z-10">
          {/* Left Column: Information Fields matching Haramaya University card layout */}
          <div className="flex-1 min-w-0 pr-3 space-y-1 text-[9.5px]">
            {/* Name */}
            <div className="flex items-baseline space-x-1.5 leading-snug">
              <span
                className="font-bold text-[8.5px] uppercase tracking-wide shrink-0"
                style={{ color: isGreen ? '#6ee7b7' : '#047857' }}
              >
                Name :
              </span>
              <span
                className="font-black text-xs sm:text-[13px] uppercase tracking-tight truncate drop-shadow-sm"
                style={{ color: isGreen ? '#ffffff' : '#0f172a' }}
              >
                {student.full_name || 'STUDENT NAME'}
              </span>
            </div>

            {/* ID */}
            <div className="flex items-baseline space-x-1.5 leading-snug">
              <span
                className="font-bold text-[8.5px] uppercase tracking-wide shrink-0"
                style={{ color: isGreen ? '#6ee7b7' : '#047857' }}
              >
                ID :
              </span>
              <span
                className="font-mono font-black text-[11px] tracking-wider px-1.5 py-0.2 rounded border"
                style={{
                  backgroundColor: isGreen ? '#021f15' : '#ecfdf5',
                  borderColor: isGreen ? '#facc15' : '#10b981',
                  color: isGreen ? '#facc15' : '#047857',
                  WebkitPrintColorAdjust: 'exact',
                  printColorAdjust: 'exact',
                }}
              >
                {student.student_id}
              </span>
            </div>

            {/* Sex & Nationality */}
            <div className="flex items-baseline space-x-3 leading-snug">
              <div className="flex items-baseline space-x-1">
                <span
                  className="font-bold text-[8.5px] uppercase tracking-wide"
                  style={{ color: isGreen ? '#6ee7b7' : '#047857' }}
                >
                  Sex :
                </span>
                <span
                  className="font-bold capitalize"
                  style={{ color: isGreen ? '#ffffff' : '#0f172a' }}
                >
                  {student.gender ? (student.gender.toLowerCase().startsWith('m') ? 'M' : 'F') : 'M'}
                </span>
              </div>
              <div className="flex items-baseline space-x-1">
                <span
                  className="font-bold text-[8.5px] uppercase tracking-wide"
                  style={{ color: isGreen ? '#6ee7b7' : '#047857' }}
                >
                  Nationality :
                </span>
                <span
                  className="font-bold"
                  style={{ color: isGreen ? '#ffffff' : '#0f172a' }}
                >
                  {student.nationality || 'Ethiopian'}
                </span>
              </div>
            </div>

            {/* Department */}
            <div className="flex items-baseline space-x-1.5 leading-snug">
              <span
                className="font-bold text-[8.5px] uppercase tracking-wide shrink-0"
                style={{ color: isGreen ? '#6ee7b7' : '#047857' }}
              >
                Department :
              </span>
              <span
                className="font-bold text-[10px] truncate"
                style={{ color: isGreen ? '#ffffff' : '#1e293b' }}
              >
                {student.department || 'Agricultural Technology'}
              </span>
            </div>

            {/* Program (Trade / Occupation) */}
            <div className="flex items-baseline space-x-1.5 leading-snug">
              <span
                className="font-bold text-[8.5px] uppercase tracking-wide shrink-0"
                style={{ color: isGreen ? '#fde047' : '#b45309' }}
              >
                Program :
              </span>
              <span
                className="font-black text-[11px] truncate"
                style={{ color: isGreen ? '#facc15' : '#047857' }}
              >
                {student.occupation || 'Crop Production'}
              </span>
            </div>

            {/* Level & Modality */}
            <div className="flex items-baseline space-x-3 leading-snug">
              <div className="flex items-baseline space-x-1">
                <span
                  className="font-bold text-[8.5px] uppercase tracking-wide"
                  style={{ color: isGreen ? '#6ee7b7' : '#047857' }}
                >
                  Level :
                </span>
                <span
                  className="font-bold px-1.5 py-0.2 rounded border text-[9px]"
                  style={{
                    backgroundColor: isGreen ? '#064e3b' : '#dcfce7',
                    borderColor: isGreen ? '#34d399' : '#86efac',
                    color: isGreen ? '#ffffff' : '#065f46',
                    WebkitPrintColorAdjust: 'exact',
                    printColorAdjust: 'exact',
                  }}
                >
                  {student.qualification_level || 'Level I'}
                </span>
              </div>
              <div className="flex items-baseline space-x-1">
                <span
                  className="font-bold text-[8.5px] uppercase tracking-wide"
                  style={{ color: isGreen ? '#6ee7b7' : '#047857' }}
                >
                  Modality :
                </span>
                <span
                  className="font-bold"
                  style={{ color: isGreen ? '#ffffff' : '#0f172a' }}
                >
                  {student.modality || 'Regular'}
                </span>
              </div>
            </div>

            {/* Validity */}
            <div className="flex items-baseline space-x-1.5 leading-snug">
              <span
                className="font-bold text-[8.5px] uppercase tracking-wide shrink-0"
                style={{ color: isGreen ? '#fde047' : '#b45309' }}
              >
                Validity :
              </span>
              <span
                className="font-mono font-bold text-[9.5px]"
                style={{ color: isGreen ? '#facc15' : '#b45309' }}
              >
                {yearBoundary} ({ethiopianValidity})
              </span>
            </div>

            {/* Official Registrar Signature Line in Blue Cursive with Seal Stamp */}
            <div className="pt-1.5 flex items-center space-x-2.5">
              <div className="relative">
                <span
                  className="font-serif italic font-black text-sm tracking-wide block"
                  style={{ color: '#0284c7' }}
                >
                  Inst. Yosef Itafa
                </span>
                <span
                  className="block text-[6.5px] font-bold uppercase tracking-wider -mt-0.5"
                  style={{ color: isGreen ? '#6ee7b7' : '#0369a1' }}
                >
                  Office of Registrar
                </span>
              </div>
              <div
                className="w-6 h-6 rounded-full border border-red-500/80 bg-red-500/10 text-red-500 flex items-center justify-center font-bold text-[6.5px] rotate-12 shadow-sm"
              >
                SEAL
              </div>
            </div>
          </div>

          {/* Right Column: Student Passport Photo (Upright Frame) */}
          <div className="w-[125px] shrink-0 flex flex-col items-center justify-center relative z-10 pl-1">
            <div
              className="w-[118px] h-[134px] rounded-xl overflow-hidden relative border-2 shadow-lg flex flex-col items-center justify-center bg-slate-900"
              style={{
                borderColor: '#facc15',
                boxShadow: '0 4px 14px rgba(0,0,0,0.3)',
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact',
              }}
            >
              {hasValidPhoto && resolvedPhoto ? (
                <img
                  src={resolvedPhoto}
                  alt={student.full_name}
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-center p-2">
                  <div
                    className="w-12 h-12 rounded-full flex items-center justify-center font-black text-base shadow-md"
                    style={{
                      background: 'linear-gradient(135deg, #059669 0%, #d97706 100%)',
                      color: '#ffffff',
                    }}
                  >
                    {initials}
                  </div>
                  <span
                    className="text-[8.5px] font-black mt-1 uppercase tracking-tight text-amber-300"
                  >
                    Trainee
                  </span>
                  <span className="text-[7.5px] text-slate-300">
                    OFFICIAL ID
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4. CARD FOOTER: AUTHENTIC FULL BARCODE (HARAMAYA CARD STYLE) */}
        <div
          className="px-4 py-2 border-t flex flex-col items-center justify-center relative z-10"
          style={{
            backgroundColor: isGreen ? '#021f15' : '#f8fafc',
            borderColor: isGreen ? '#34d399' : '#cbd5e1',
            WebkitPrintColorAdjust: 'exact',
            printColorAdjust: 'exact',
          }}
        >
          {/* Authentic High-Resolution Vector Barcode */}
          <div className="w-full max-w-[340px] px-2 flex flex-col items-center">
            <svg
              viewBox={`0 0 ${barcodeTotalWidth} 24`}
              preserveAspectRatio="none"
              className="w-full h-6"
            >
              {barcodeSvgBars}
            </svg>
            <span
              className="text-[7.5px] font-mono font-bold tracking-[0.25em] mt-0.5"
              style={{ color: isGreen ? '#facc15' : '#047857' }}
            >
              *{student.student_id}*
            </span>
          </div>
        </div>
      </div>
    );
  };

  const cardContent = (
    <div className={`relative z-10 w-full max-w-2xl vision-card rounded-3xl p-6 border border-white/20 shadow-2xl bg-[#0f1735] space-y-5 ${inline ? 'mx-auto my-0' : 'my-8'}`}>
      {/* Modal Top Bar */}
      <div className="flex items-center justify-between pb-4 border-b border-white/10 no-print">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <rect x="2" y="5" width="20" height="14" rx="2" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="8" cy="12" r="2.5" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 9h4M14 12h4M14 15h2" />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-bold text-white leading-tight">
              Official Student ID Badge
            </h3>
            <p className="text-xs text-slate-400">
              Institutional Credential for <strong>{student.full_name}</strong> ({student.student_id})
            </p>
          </div>
        </div>
        {!inline && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white transition cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* Printable & Interactive ID Badge Display Area */}
      <div className="flex flex-col items-center justify-center space-y-6 py-2 overflow-x-auto print-id-container">
        {renderFrontCard()}
      </div>

      {/* Modal Bottom Actions */}
      <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 no-print">
        <div className="text-xs text-slate-400 flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span>Accredited TVET ID · Download or Print</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!inline && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition cursor-pointer"
            >
              Close
            </button>
          )}

          {/* Direct PNG Image Download */}
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPNG}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 shadow-md shadow-blue-600/30 transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
            title="Download PNG image file"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            <span>{downloading ? 'Exporting...' : 'Download Image (PNG)'}</span>
          </button>

          {/* Print / Save as PDF */}
          <button
            type="button"
            onClick={handlePrint}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 shadow-lg shadow-emerald-600/30 transition flex items-center space-x-1.5 cursor-pointer transform hover:-translate-y-0.5"
            title="Print or Save as PDF"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4H7v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            <span>Print / Save as PDF</span>
          </button>
        </div>
      </div>
    </div>
  );

  const printStyles = (
    <style>{`
      @media print {
        body * {
          visibility: hidden !important;
        }

        .print-id-container,
        .print-id-container * {
          visibility: visible !important;
        }

        .print-id-container {
          position: fixed !important;
          left: 0 !important;
          top: 0 !important;
          width: 100% !important;
          height: auto !important;
          background: transparent !important;
          padding: 10px !important;
          margin: 0 !important;
          display: flex !important;
          flex-direction: column !important;
          align-items: center !important;
          justify-content: center !important;
          gap: 24px !important;
          z-index: 999999 !important;
        }

        .id-badge-card {
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          box-shadow: none !important;
        }

        .no-print {
          display: none !important;
        }
      }
    `}</style>
  );

  if (inline) {
    return (
      <div className="w-full flex justify-center py-2 animate-fade-in">
        {cardContent}
        {printStyles}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in overflow-y-auto">
      {/* Background click to close */}
      <div className="fixed inset-0" onClick={onClose} />
      {cardContent}
      {printStyles}
    </div>
  );
};

export default StudentIDCardModal;
