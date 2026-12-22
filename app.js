
let liffProfile = null;

const GAS_URL =
  'https://script.google.com/macros/s/AKfycbz14A1FjQRCWOT427jwoLhEG-UTRgPTFS8gguUWTppOJ4Jnjacd-QxQ4R4yD18Cx6i0/exec';

const REQUEST_TIMEOUT_MS = 30000;

async function fetchJsonWithTimeout(url, options) {
  const controller = new AbortController();
  const timeoutId = setTimeout(
    function () {
      controller.abort();
    },
    REQUEST_TIMEOUT_MS
  );

  try {
    const response = await fetch(
      url,
      Object.assign({}, options, {
        signal: controller.signal
      })
    );

    if (!response.ok) {
      throw new Error(
        `เซิร์ฟเวอร์ตอบกลับด้วยสถานะ ${response.status}`
      );
    }

    const contentType =
      response.headers.get('content-type') || '';

    if (!contentType.includes('application/json')) {
      throw new Error(
        'รูปแบบคำตอบจากเซิร์ฟเวอร์ไม่ถูกต้อง'
      );
    }

    return await response.json();

  } catch (error) {
    if (error && error.name === 'AbortError') {
      throw new Error(
        'การเชื่อมต่อหมดเวลา กรุณาลองใหม่อีกครั้ง'
      );
    }

    throw error;

  } finally {
    clearTimeout(timeoutId);
  }
}

async function initializeLiff() {

  const info =
    document.getElementById('liffUserInfo');

  try {

    info.textContent =
      'เริ่ม LIFF...';

    await liff.init({
      liffId: '2011529431-bRn6gKcu'
    });

    info.textContent =
      'LIFF Initialized';

    if (!liff.isLoggedIn()) {

      info.textContent =
        'ยังไม่ได้เข้าสู่ระบบ LINE';

      return;
    }

    info.textContent =
      'กำลังอ่านข้อมูลผู้ใช้...';

    liffProfile =
      await liff.getProfile();

    info.textContent =
      'ผู้ใช้งาน: ' +
      liffProfile.displayName;

  } catch (error) {

    info.textContent =
      'LIFF Error: ' +
      error.message;

    console.error(
      'LIFF INIT ERROR:',
      error
    );
  }
}

let currentCollageBase64 = '';
let isProcessingImages = false;
let imageProcessingGeneration = 0;
let isSubmittingReport = false;
let imageProcessingFailed = false;
document.addEventListener('DOMContentLoaded', function () {
  initializeLiff();
const shiftSelect =
        document.getElementById('shift');

const savedShift =
  localStorage.getItem('dailyReportShift');

if (savedShift) {
  shiftSelect.value = savedShift;
}

shiftSelect.addEventListener(
  'change',
  function () {

    localStorage.setItem(
      'dailyReportShift',
      shiftSelect.value
    );

  }
);

  const dateInput =
  document.getElementById('date');

    const today =
    new Date();

    const year =
    today.getFullYear();

    const month =
    String(
        today.getMonth() + 1
    ).padStart(2, '0');

    const day =
    String(
        today.getDate()
    ).padStart(2, '0');

    dateInput.value =
    `${year}-${month}-${day}`;
  const reportForm =
  document.getElementById('reportForm');

const lineSelect =
  document.getElementById('line');

const modelSelect =
  document.getElementById('model');

const machineSelect =
  document.getElementById('machine');


const modelOptions = {

  J17: [
    'A5LMA0040'
  ],

  K27: [
    'A5LMB0040'
  ],
  S27: [
    'S8A PA 0030 Diorite'
  ]

};


function updateModelOptions() {

  const selectedLine =
    lineSelect.value;

  const isS27 = selectedLine === 'S27';
  document.getElementById('robot1Heading').hidden = !isS27;
  const robot2Fields = document.getElementById('robot2Fields');
  robot2Fields.hidden = !isS27;
  robot2Fields.disabled = !isS27;
  if (!isS27) {
    ['robot2Pass', 'robot2Fail', 'robot2PowerOn'].forEach(id => {
      document.getElementById(id).value = '';
    });
  }

  modelSelect.innerHTML =
    '<option value="">-- Select Model --</option>';

  if (!modelOptions[selectedLine]) {
    return;
  }

  modelOptions[selectedLine].forEach(
    function (model) {

      const option =
        document.createElement('option');

      option.value = model;
      option.textContent = model;

      modelSelect.appendChild(option);

    }
  );
  if (modelOptions[selectedLine].length === 1) {
    modelSelect.value =
        modelOptions[selectedLine][0];
    }

}


const savedLine =
    localStorage.getItem('dailyReportLine');

    if (savedLine) {
    lineSelect.value = savedLine;
    }

    updateModelOptions();


    const savedMachine =
    localStorage.getItem('dailyReportMachine');

    if (savedMachine) {
    machineSelect.value = savedMachine;
    }


machineSelect.addEventListener(
    'change',
    function () {

        localStorage.setItem(
        'dailyReportMachine',
        machineSelect.value
        );

    }
    );


    lineSelect.addEventListener(
    'change',
    function () {

        localStorage.setItem(
        'dailyReportLine',
        lineSelect.value
        );

        updateModelOptions();

    }
    );

  reportForm.addEventListener(
    'submit',
    async function (event) {

      event.preventDefault();
      if (isSubmittingReport) return;
      if (imageProcessingFailed) {
        alert('กรุณาเลือกภาพใหม่หรือกดล้างรูปก่อนส่งรายงาน');
        return;
      }
      if (isProcessingImages) {

        alert(
            'กำลังประมวลผลรูป กรุณารอสักครู่'
        );

        return;
        }
        const robots = lineSelect.value === 'S27' ? [
          {robot: 1, pass: document.getElementById('pass').value,
            fail: document.getElementById('fail').value, powerOn: document.getElementById('powerOn').value},
          {robot: 2, pass: document.getElementById('robot2Pass').value,
            fail: document.getElementById('robot2Fail').value, powerOn: document.getElementById('robot2PowerOn').value}
        ] : null;
        const confirmMessage =
        'ยืนยันส่งรายงาน?\n\n' +
        'Date: ' +
        document.getElementById('date').value +
        '\n' +
        'Shift: ' +
        document.getElementById('shift').value +
        '\n' +
        'Line: ' +
        document.getElementById('line').value +
        '\n' +
        'Model: ' +
        document.getElementById('model').value +
        '\n' +
        (robots ? 'Robot 1\n' : '') +
        'Pass: ' +
        document.getElementById('pass').value +
        '\n' +
        'Fail: ' +
        document.getElementById('fail').value +
        '\n' +
        'Power On: ' +
        (document.getElementById('powerOn').value === '' ? 'ไม่ระบุ' : document.getElementById('powerOn').value) +
        '\n' +
        (robots ? 'Robot 2\nPass: ' + robots[1].pass + '\nFail: ' + robots[1].fail +
          '\nPower On: ' + (robots[1].powerOn === '' ? 'ไม่ระบุ' : robots[1].powerOn) + '\n' : '') +
        'WIP: ' +
        document.getElementById('wip').value;

        const confirmed =
        confirm(confirmMessage);

        if (!confirmed) {
        return;
        }
      const submitButton =
      document.getElementById('submitButton');

      const formStatus =
      document.getElementById('formStatus');

      submitButton.disabled = true;
      isSubmittingReport = true;
      imageInput.disabled = true;
      clearImagesButton.disabled = true;
      submitButton.setAttribute('aria-busy', 'true');
      submitButton.textContent = 'กำลังส่งรายงาน...';
      formStatus.textContent = 'กำลังส่งรายงาน กรุณารอสักครู่';
      const rawDate =
        document.getElementById('date').value;

      const formattedDate =
        rawDate.replaceAll('-', '/');

       const report = {
        date: formattedDate,
        shift: document.getElementById('shift').value,
        line: document.getElementById('line').value,
        model: document.getElementById('model').value,
        machine: document.getElementById('machine').value,
        pass: document.getElementById('pass').value,
        fail: document.getElementById('fail').value,
        powerOn: document.getElementById('powerOn').value,
        wip: document.getElementById('wip').value,
        issue: document.getElementById('issue').value,
        solution: document.getElementById('solution').value,
        fixTime: document.getElementById('fixTime').value,
         
        appendProblem:
        document.getElementById('appendProblem').checked,
    
        remark: document.getElementById('remark').value,
      
        reporterName: liffProfile ? liffProfile.displayName : '',
        reporterUserId: liffProfile ? liffProfile.userId : '',
      
        imageBase64: currentCollageBase64
      };
    if (robots) {
      report.robots = robots;
      delete report.pass;
      delete report.fail;
      delete report.powerOn;
    }
    try {

  const body = JSON.stringify(report);
  BftImages.assertPayload(body);
  const result = await fetchJsonWithTimeout(GAS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: body
  });


  // GAS ตอบกลับว่าไม่สำเร็จ
  if (!result.success) {
    throw new Error(
      result.error || 'ไม่สามารถบันทึกข้อมูลได้'
    );
  }

  // ===== บันทึกสำเร็จจริง =====

  console.log('SAVE SUCCESS');

  submitButton.textContent = 'ส่งรายงาน';
  submitButton.disabled = false;
  submitButton.setAttribute('aria-busy', 'false');
  formStatus.textContent = 'บันทึกรายงานสำเร็จ';
      
  // ล้างเฉพาะข้อมูลของ Report
  document.getElementById('pass').value = '';
  document.getElementById('fail').value = '';
  document.getElementById('powerOn').value = '';
  document.getElementById('robot2Pass').value = '';
  document.getElementById('robot2Fail').value = '';
  document.getElementById('robot2PowerOn').value = '';
  document.getElementById('wip').value = '';
  document.getElementById('issue').value = '';
  document.getElementById('solution').value = '';
  document.getElementById('fixTime').value = '';
  document.getElementById('remark').value = '';

  // ล้างรูป
  imageInput.value = '';
  currentCollageBase64 = '';
  imageProcessingFailed = false;
  document.getElementById('imageStatus').textContent = 'ยังไม่ได้เลือกรูป';

  clearImagesButton.style.display = 'none';

  const canvas =
    document.getElementById('collageCanvas');

  const ctx =
    canvas.getContext('2d');

  ctx.clearRect(
    0,
    0,
    canvas.width,
    canvas.height
  );

} catch (error) {

  const errorMessage =
    error instanceof Error
      ? error.message
      : String(error);

  console.error('SAVE ERROR:', error);
  alert('บันทึกรายงานไม่สำเร็จ\n' + errorMessage);
  submitButton.disabled = false;
  submitButton.setAttribute('aria-busy', 'false');
  formStatus.textContent =
    'เกิดข้อผิดพลาด: ' + errorMessage;

  submitButton.textContent =
    'เกิดข้อผิดพลาด - ลองส่งอีกครั้ง';
} finally {
  isSubmittingReport = false;
  imageInput.disabled = false;
  clearImagesButton.disabled = false;
}

    }
  );
  const imageInput =
  document.getElementById('images');
const clearImagesButton =
  document.getElementById('clearImagesButton');

const imageStatus = document.getElementById('imageStatus');
const canvas = document.getElementById('collageCanvas');

function resetImagePreview() {
  currentCollageBase64 = '';
  canvas.width = 1;
  canvas.height = 1;
}

function clearSelectedImages() {
  imageProcessingGeneration++;
  isProcessingImages = false;
  imageProcessingFailed = false;
  imageInput.value = '';
  resetImagePreview();
  clearImagesButton.style.display = 'none';
  imageStatus.textContent = 'ยังไม่ได้เลือกรูป';
}

clearImagesButton.addEventListener('click', clearSelectedImages);

imageInput.addEventListener('change', async function () {
  const selectedImages = Array.from(imageInput.files);
  const generation = ++imageProcessingGeneration;
  resetImagePreview();
  imageProcessingFailed = false;
  isProcessingImages = selectedImages.length > 0;
  clearImagesButton.style.display = selectedImages.length ? 'inline-block' : 'none';
  if (!selectedImages.length) {
    imageStatus.textContent = 'ยังไม่ได้เลือกรูป';
    return;
  }

  const isCurrent = () => generation === imageProcessingGeneration;
  try {
    const result = await BftImages.createCollage(selectedImages, {
      isCurrent,
      progress: (current, total) => {
        if (isCurrent()) imageStatus.textContent = `กำลังประมวลผลรูป ${current}/${total}`;
      }
    });
    if (!isCurrent()) return;
    const previewImage = new Image();
    await new Promise((resolve, reject) => {
      previewImage.onload = resolve;
      previewImage.onerror = reject;
      previewImage.src = result.dataUrl;
    });
    if (!isCurrent()) return;
    canvas.width = result.width;
    canvas.height = result.height;
    canvas.getContext('2d').drawImage(previewImage, 0, 0);
    currentCollageBase64 = result.dataUrl;
    imageStatus.textContent = `พร้อมส่ง ${selectedImages.length} รูป • ${result.width} × ${result.height} • ${Math.round(result.blob.size / 1024)} KB`;
  } catch (error) {
    if (!isCurrent()) return;
    resetImagePreview();
    imageProcessingFailed = true;
    imageStatus.textContent = error.message + ' — เลือกรูปใหม่หรือกดล้างรูป';
    imageInput.value = '';
  } finally {
    if (isCurrent()) isProcessingImages = false;
  }
});
});
