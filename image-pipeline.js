/* Shared image processing for Daily Report and Supervisor. No image is uploaded here. */
(function (root) {
  'use strict';

  const MiB = 1024 * 1024;
  const limits = Object.freeze({ count: 4, fileBytes: 20 * MiB, totalBytes: 60 * MiB,
    outputBytes: 2 * MiB, width: 2400, height: 1800, maxPixels: 50_000_000 });
  const types = { 'image/jpeg': 'jpeg', 'image/jpg': 'jpeg', 'image/png': 'png',
    'image/heic': 'heif', 'image/heif': 'heif', 'image/heic-sequence': 'heif', 'image/heif-sequence': 'heif' };
  const extensions = { jpg: 'jpeg', jpeg: 'jpeg', png: 'png', heic: 'heif', heif: 'heif' };
  const heifBrands = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1'];
  let decoderPromise;
  let processingQueue = Promise.resolve();

  function validateSelection(files) {
    if (files.length > limits.count) throw new Error('เลือกได้สูงสุด 4 รูป');
    if (files.some(file => !file.size || file.size > limits.fileBytes)) throw new Error('รูปแต่ละไฟล์ต้องมีขนาดมากกว่า 0 และไม่เกิน 20 MB');
    if (files.reduce((sum, file) => sum + file.size, 0) > limits.totalBytes) throw new Error('ขนาดรูปรวมต้องไม่เกิน 60 MB');
  }

  async function detectFormat(file) {
    const mime = String(file.type || '').toLowerCase();
    const extension = String(file.name || '').toLowerCase().split('.').pop();
    const declared = types[mime];
    const named = extensions[extension];
    if ((!declared && mime && mime !== 'application/octet-stream') || (!declared && !named)) {
      throw new Error('รองรับเฉพาะ JPEG, PNG, HEIC และ HEIF');
    }
    const bytes = new Uint8Array(await file.slice(0, 256).arrayBuffer());
    const ascii = (from, to) => String.fromCharCode(...bytes.slice(from, to));
    let actual = null;
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) actual = 'jpeg';
    else if ([137,80,78,71,13,10,26,10].every((b,i) => bytes[i] === b)) actual = 'png';
    else if (ascii(4, 8) === 'ftyp') {
      for (let i = 8; i + 4 <= bytes.length; i += 4) {
        if (i !== 12 && heifBrands.includes(ascii(i, i + 4))) actual = 'heif';
      }
    }
    if (!actual || (declared && declared !== actual) || (named && named !== actual)) {
      throw new Error('ชนิดไฟล์ไม่ตรงกับข้อมูลรูปภาพ หรือไฟล์เสียหาย');
    }
    return actual;
  }

  function loadDecoder() {
    if (typeof root.HeicTo === 'function') return Promise.resolve(root.HeicTo);
    if (!decoderPromise) {
      decoderPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'vendor/heic-to-1.6.7.js';
        script.onload = () => typeof root.HeicTo === 'function' ? resolve(root.HeicTo) : reject(new Error('ตัวแปลง HEIC ไม่พร้อมใช้งาน'));
        script.onerror = () => { script.remove(); reject(new Error('โหลดตัวแปลง HEIC ไม่สำเร็จ')); };
        document.head.appendChild(script);
      }).catch(error => { decoderPromise = null; throw error; });
    }
    return decoderPromise;
  }

  async function nativeDecode(blob) {
    if (typeof root.createImageBitmap === 'function') {
      try {
        const bitmap = await root.createImageBitmap(blob, {imageOrientation: 'from-image'});
        return {image: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close()};
      } catch (_) { /* Older browsers may only support HTMLImageElement decoding. */ }
    }
    const url = URL.createObjectURL(blob);
    const image = new Image();
    try {
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url; });
      return {image, width: image.naturalWidth, height: image.naturalHeight,
        release: () => { image.src = ''; URL.revokeObjectURL(url); }};
    } catch (error) { URL.revokeObjectURL(url); throw error; }
  }

  async function decodeImage(file, format) {
    try { return await nativeDecode(file); }
    catch (nativeError) {
      if (format !== 'heif') throw new Error('เปิดรูป JPEG/PNG ไม่สำเร็จ กรุณาเลือกไฟล์ใหม่');
      try {
        const convert = await loadDecoder();
        const jpeg = await convert({blob: file, type: 'image/jpeg', quality: 0.95});
        return await nativeDecode(jpeg);
      } catch (error) { throw new Error('แปลงรูป HEIC/HEIF ไม่สำเร็จ กรุณาลองรูปอื่นหรือเลือก JPEG'); }
    }
  }

  function positions(count) {
    if (count === 1) return [[0,0,2400,1800]];
    if (count === 2) return [[0,0,1200,1800],[1200,0,1200,1800]];
    return [[0,0,1200,900],[1200,0,1200,900],[0,900,1200,900],[1200,900,1200,900]].slice(0,count);
  }

  function drawContained(ctx, decoded, box) {
    const [x,y,w,h] = box;
    const scale = Math.min(w / decoded.width, h / decoded.height, 1);
    const width = Math.round(decoded.width * scale), height = Math.round(decoded.height * scale);
    ctx.drawImage(decoded.image, x + (w-width)/2, y + (h-height)/2, width, height);
  }

  function jpegBlob(canvas, quality) {
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob && blob.type === 'image/jpeg' ? resolve(blob) : reject(new Error('บีบอัดภาพไม่สำเร็จ')), 'image/jpeg', quality));
  }

  async function compress(canvas) {
    for (const factor of [1, 0.85, 0.7]) {
      const output = factor === 1 ? canvas : document.createElement('canvas');
      if (factor !== 1) {
        output.width = Math.round(canvas.width * factor); output.height = Math.round(canvas.height * factor);
        output.getContext('2d').drawImage(canvas, 0, 0, output.width, output.height);
      }
      try {
        for (const quality of [0.92, 0.84, 0.74, 0.64]) {
          const blob = await jpegBlob(output, quality);
          if (blob.size <= limits.outputBytes) return {blob, width: output.width, height: output.height, quality};
        }
      } finally { if (output !== canvas) { output.width = 1; output.height = 1; } }
    }
    throw new Error('รูปหลังบีบอัดยังเกิน 2 MB กรุณาลดจำนวนรูป');
  }

  function toDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('อ่านรูปที่บีบอัดแล้วไม่สำเร็จ'));
      reader.readAsDataURL(blob);
    });
  }

  function assertPayload(body) {
    if (new Blob([body]).size > 3 * MiB) throw new Error('ข้อมูลรายงานหลังประมวลผลเกิน 3 MB กรุณาลดขนาดรูปหรือข้อความ');
  }

  // Keep both JPEGs within the existing 3 MiB JSON request budget.
  async function createSharePreview(blob) {
    const decoded = await nativeDecode(blob);
    const canvas = document.createElement('canvas');
    try {
      for (const maxDimension of [800, 600, 400]) {
        const scale = Math.min(1, maxDimension / Math.max(decoded.width, decoded.height));
        canvas.width = Math.max(1, Math.round(decoded.width * scale));
        canvas.height = Math.max(1, Math.round(decoded.height * scale));
        canvas.getContext('2d').drawImage(decoded.image, 0, 0, canvas.width, canvas.height);
        for (const quality of [0.84, 0.7, 0.55]) {
          const preview = await jpegBlob(canvas, quality);
          if (preview.size <= 200 * 1024) return await toDataUrl(preview);
        }
      }
      throw new Error('สร้างรูปตัวอย่างสำหรับ LINE ไม่สำเร็จ');
    } finally {
      decoded.release();
      canvas.width = 1;
      canvas.height = 1;
    }
  }

  function createCollage(files, {isCurrent = () => true, progress = () => {}, preserveAspect = false} = {}) {
    const run = async () => {
      validateSelection(files);
      if (!files.length) throw new Error('กรุณาเลือกรูป');
      if (preserveAspect && files.length !== 1) throw new Error('กรุณาประมวลผลรูปทีละภาพ');
      const canvas = document.createElement('canvas');
      canvas.width = limits.width; canvas.height = limits.height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,canvas.width,canvas.height);
      const boxes = positions(files.length);
      try {
        for (let i = 0; i < files.length; i++) {
          if (!isCurrent()) throw new Error('ยกเลิกการประมวลผล');
          progress(i + 1, files.length);
          const format = await detectFormat(files[i]);
          const decoded = await decodeImage(files[i], format);
          try {
            if (!isCurrent()) throw new Error('ยกเลิกการประมวลผล');
            if (!decoded.width || !decoded.height || decoded.width * decoded.height > limits.maxPixels) {
              throw new Error('ความละเอียดต้นฉบับเกิน 50 ล้านพิกเซล กรุณาลดขนาดรูป');
            }
            if (preserveAspect) {
              const scale = Math.min(1, limits.width / decoded.width, limits.height / decoded.height);
              canvas.width = Math.max(1, Math.round(decoded.width * scale));
              canvas.height = Math.max(1, Math.round(decoded.height * scale));
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(decoded.image, 0, 0, canvas.width, canvas.height);
            } else {
              drawContained(ctx, decoded, boxes[i]);
            }
          } finally { decoded.release(); }
        }
        if (!isCurrent()) throw new Error('ยกเลิกการประมวลผล');
        const result = await compress(canvas);
        result.dataUrl = await toDataUrl(result.blob);
        if (!isCurrent()) throw new Error('ยกเลิกการประมวลผล');
        return result;
      } finally { canvas.width = 1; canvas.height = 1; }
    };
    // Serialize jobs, including superseded selections, to avoid overlapping HEIC decodes.
    const job = processingQueue.then(run);
    processingQueue = job.catch(() => {});
    return job;
  }

  root.BftImages = Object.freeze({limits, validateSelection, detectFormat, createCollage, createSharePreview, assertPayload});
})(globalThis);
