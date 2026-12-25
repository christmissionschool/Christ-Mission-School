/**
 * Offline fallback data for the admin dashboard, used only when the API cannot be reached.
 * Generated from the server's own seeds in server/store.js so both stay identical.
 */
import type {
  Admission,
  AdmissionFormConfigStore,
  AdmissionFormSession,
  MediaAsset,
  NewsPost,
  PageDocument,
  PageSlug,
  SocialLinkConfig,
} from '../types';

export function createSeedAdmissionSession(
  academicYear = '2026–2027',
  id = 'sess-2026-27',
  prefix = 'CMS-2026-',
  published = true
): AdmissionFormSession {
  const now = '2026-12-16T12:00:00.000Z';
  const startYear = parseInt(String(academicYear).slice(0, 4), 10) || 2026;
  const session = {
    id,
    academicYear,
    applicationIdPrefix: prefix,
    nextSequenceNumber: published ? 1011 : 1,
    version: 1,
    schemaStatus: published ? 'Published' : 'Draft',
    lastSavedAt: now,
    lastPublishedAt: published ? now : undefined,
    window: {
      status: 'open',
      startDate: `${startYear - 1}-11-01`,
      closingDate: `${startYear + 1}-04-30`,
      closedBannerMessage:
        'Admissions for this academic session are currently closed. Please contact the Mirganj Campus Admissions Office (+91 77829 54214) for waitlist inquiries.',
    },
    header: {
      title: 'ADMISSION FORM',
      subtitle: `Academic Session ${academicYear}`,
      mediumBadge: 'Medium of Instruction: English Medium Only',
      ageEligibilityNotice: `Minimum age for Nursery admission is 3+ years as of 31 March ${startYear}. Please verify Date of Birth against the Birth Certificate.`,
      instructions:
        'Please complete all mandatory fields accurately in BLOCK LETTERS and upload clear scanned copies of required documents.',
      declarationTerms:
        'I hereby declare that all information provided in this admission application is true and correct to the best of my knowledge. I agree to abide by the rules, academic discipline, and values of Christ Mission School, Purnea.',
    },
    grades: [
      { id: 'grd-nursery', name: 'Nursery', enabled: true, order: 0, seatLimit: 40, minDob: `${startYear - 5}-04-01`, maxDob: `${startYear - 3}-03-31`, fee: 150 },
      { id: 'grd-lkg', name: 'LKG', enabled: true, order: 1, seatLimit: 40, minDob: `${startYear - 6}-04-01`, maxDob: `${startYear - 4}-03-31`, fee: 150 },
      { id: 'grd-ukg', name: 'UKG', enabled: true, order: 2, seatLimit: 40, minDob: `${startYear - 7}-04-01`, maxDob: `${startYear - 5}-03-31`, fee: 150 },
      { id: 'grd-1', name: 'Class 1', enabled: true, order: 3, seatLimit: 45, minDob: `${startYear - 8}-04-01`, maxDob: `${startYear - 6}-03-31`, fee: 150 },
      { id: 'grd-2', name: 'Class 2', enabled: true, order: 4, seatLimit: 45, minDob: `${startYear - 9}-04-01`, maxDob: `${startYear - 7}-03-31`, fee: 150 },
      { id: 'grd-3', name: 'Class 3', enabled: true, order: 5, seatLimit: 45, minDob: `${startYear - 10}-04-01`, maxDob: `${startYear - 8}-03-31`, fee: 150 },
      { id: 'grd-4', name: 'Class 4', enabled: true, order: 6, seatLimit: 45, minDob: `${startYear - 11}-04-01`, maxDob: `${startYear - 9}-03-31`, fee: 150 },
      { id: 'grd-5', name: 'Class 5', enabled: true, order: 7, seatLimit: 45, minDob: `${startYear - 12}-04-01`, maxDob: `${startYear - 10}-03-31`, fee: 150 },
      { id: 'grd-6', name: 'Class 6', enabled: true, order: 8, seatLimit: 40, minDob: `${startYear - 13}-04-01`, maxDob: `${startYear - 11}-03-31`, fee: 200 },
      { id: 'grd-7', name: 'Class 7', enabled: true, order: 9, seatLimit: 40, minDob: `${startYear - 14}-04-01`, maxDob: `${startYear - 12}-03-31`, fee: 200 },
      { id: 'grd-8', name: 'Class 8', enabled: true, order: 10, seatLimit: 40, minDob: `${startYear - 15}-04-01`, maxDob: `${startYear - 13}-03-31`, fee: 200 },
      { id: 'grd-9', name: 'Class 9', enabled: false, order: 11, seatLimit: 35, minDob: '', maxDob: '', fee: 250 },
    ],
    studentPhoto: {
      status: 'mandatory',
      maxSizeMb: 2,
      label: 'Upload Passport-Size Photo',
      helperText: 'JPG/PNG/WEBP, Max 2MB · Clear front-facing student portrait',
      enableCropZoom: true,
    },
    parentPhoto: {
      status: 'optional',
      maxSizeMb: 2,
      label: "Father's / Guardian's Photo",
      helperText: 'JPG/PNG/WEBP, Max 2MB · Passport-size portrait',
      enableCropZoom: true,
    },
    motherPhoto: {
      status: 'optional',
      maxSizeMb: 2,
      label: "Mother's Photo",
      helperText: 'JPG/PNG/WEBP, Max 2MB · Passport-size portrait',
      enableCropZoom: true,
    },
    sections: [
      {
        id: 'sec-student',
        title: 'Student Details',
        description: 'Applicant personal particulars matching official birth records.',
        fields: [
          {
            id: 'fld-student-name',
            key: 'student_name',
            type: 'text',
            label: 'Full Name of Student',
            placeholder: 'Enter student full name in BLOCK LETTERS',
            helperText: 'Must match the municipal Birth Certificate.',
            required: true,
            visible: true,
            width: 'half',
            validation: { minLength: 2, maxLength: 80 },
          },
          {
            id: 'fld-dob',
            key: 'dob',
            type: 'date',
            label: 'Date of Birth',
            placeholder: '',
            helperText: 'Checked automatically against grade age eligibility.',
            required: true,
            visible: true,
            width: 'half',
            validation: {},
          },
          {
            id: 'fld-gender',
            key: 'gender',
            type: 'radio',
            label: 'Gender',
            placeholder: '',
            helperText: '',
            required: true,
            visible: true,
            width: 'half',
            options: ['Male', 'Female', 'Other'],
            validation: {},
          },
          {
            id: 'fld-blood',
            key: 'blood_group',
            type: 'select',
            label: 'Blood Group',
            placeholder: 'Select blood group',
            helperText: '',
            required: false,
            visible: true,
            width: 'half',
            options: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
            validation: {},
          },
          {
            id: 'fld-nationality',
            key: 'nationality',
            type: 'text',
            label: 'Nationality',
            placeholder: 'Indian',
            helperText: '',
            required: true,
            visible: true,
            width: 'half',
            validation: {},
          },
          {
            id: 'fld-religion',
            key: 'religion',
            type: 'select',
            label: 'Religion',
            placeholder: 'Select religion',
            helperText: '',
            required: true,
            visible: true,
            width: 'half',
            options: ['Christianity', 'Hinduism', 'Islam', 'Sikhism', 'Buddhism', 'Jainism', 'Other'],
            validation: {},
          },
          {
            id: 'fld-aadhaar',
            key: 'aadhaar',
            type: 'text',
            label: 'Student Aadhaar Number',
            placeholder: '1234 5678 9012',
            helperText: 'Optional for Nursery applicants if not yet issued.',
            required: false,
            visible: true,
            width: 'half',
            validation: {
              pattern: '^(\\d{4}\\s?\\d{4}\\s?\\d{4})?$',
              patternMessage: 'Enter a valid 12-digit Aadhaar number.',
            },
          },
        ],
      },
      {
        id: 'sec-parent',
        title: 'Parent / Guardian Info',
        description: 'Primary contact and residential details for school communications.',
        fields: [
          {
            id: 'fld-father-name',
            key: 'father_name',
            type: 'text',
            label: "Father's / Guardian's Full Name",
            placeholder: "Enter father's or guardian's name",
            helperText: '',
            required: true,
            visible: true,
            width: 'half',
            validation: { minLength: 2, maxLength: 80 },
          },
          {
            id: 'fld-father-occ',
            key: 'father_occupation',
            type: 'text',
            label: "Father's Occupation",
            placeholder: 'e.g. Teacher, Business, Government Service',
            helperText: '',
            required: false,
            visible: true,
            width: 'half',
            validation: {},
          },
          {
            id: 'fld-mother-name',
            key: 'mother_name',
            type: 'text',
            label: "Mother's Full Name",
            placeholder: "Enter mother's full name",
            helperText: '',
            required: true,
            visible: true,
            width: 'half',
            validation: { minLength: 2, maxLength: 80 },
          },
          {
            id: 'fld-parent-phone',
            key: 'parent_phone',
            type: 'phone',
            label: 'Primary Mobile / WhatsApp Number',
            placeholder: '10-digit mobile number',
            helperText: 'Used for interview scheduling and SMS/WhatsApp updates.',
            required: true,
            visible: true,
            width: 'half',
            validation: {
              pattern: '^(\\+91[\\s-]?)?[6-9]\\d{9}$',
              patternMessage: 'Enter a valid 10-digit Indian mobile number.',
            },
          },
          {
            id: 'fld-parent-email',
            key: 'parent_email',
            type: 'email',
            label: 'Parent Email Address',
            placeholder: 'parent@example.com',
            helperText: 'Admission confirmation & receipt will be sent here.',
            required: false,
            visible: true,
            width: 'half',
            validation: {},
          },
          {
            id: 'fld-pin',
            key: 'pin_code',
            type: 'text',
            label: 'PIN Code',
            placeholder: '854304',
            helperText: '6-digit Bihar / India postal code.',
            required: true,
            visible: true,
            width: 'half',
            validation: {
              pattern: '^\\d{6}$',
              patternMessage: 'PIN code must be exactly 6 digits.',
            },
          },
          {
            id: 'fld-address',
            key: 'residential_address',
            type: 'textarea',
            label: 'Complete Residential Address',
            placeholder: 'House No., Street, Village/Town, District, Bihar',
            helperText: '',
            required: true,
            visible: true,
            width: 'full',
            validation: { minLength: 8, maxLength: 300 },
          },
        ],
      },
      {
        id: 'sec-academic',
        title: 'Academic History',
        description: 'Previous schooling details (automatically hidden for Nursery applicants).',
        fields: [
          {
            id: 'fld-prev-school',
            key: 'previous_school_name',
            type: 'text',
            label: 'Previous School Name',
            placeholder: 'Enter name of last attended school',
            helperText: 'Shown only for grades above Nursery.',
            required: true,
            visible: true,
            width: 'half',
            validation: {},
            condition: {
              enabled: true,
              dependsOnFieldKey: 'class_applying',
              operator: 'not_equals',
              value: 'Nursery',
            },
          },
          {
            id: 'fld-prev-board',
            key: 'previous_board',
            type: 'select',
            label: 'Board / Affiliation',
            placeholder: 'Select board',
            helperText: '',
            required: false,
            visible: true,
            width: 'half',
            options: ['CBSE', 'ICSE', 'BSEB (Bihar Board)', 'Other State Board', 'Not Applicable'],
            validation: {},
            condition: {
              enabled: true,
              dependsOnFieldKey: 'class_applying',
              operator: 'not_equals',
              value: 'Nursery',
            },
          },
          {
            id: 'fld-tc-no',
            key: 'tc_number',
            type: 'text',
            label: 'Transfer Certificate (TC) Number',
            placeholder: 'Optional if awaiting issue',
            helperText: '',
            required: false,
            visible: true,
            width: 'half',
            validation: {},
            condition: {
              enabled: true,
              dependsOnFieldKey: 'class_applying',
              operator: 'not_equals',
              value: 'Nursery',
            },
          },
        ],
      },
      {
        id: 'sec-transport',
        title: 'Transport & Support Services',
        description: 'Optional school bus facility and student support requests.',
        fields: [
          {
            id: 'fld-transport-req',
            key: 'transport_required',
            type: 'radio',
            label: 'School Transport Required?',
            placeholder: '',
            helperText: 'Select Yes to choose a Mirganj / Purnea bus route.',
            required: true,
            visible: true,
            width: 'half',
            options: ['No', 'Yes'],
            validation: {},
          },
          {
            id: 'fld-bus-route',
            key: 'bus_route',
            type: 'select',
            label: 'Preferred Bus Route',
            placeholder: 'Select pickup corridor',
            helperText: 'Available routes operated by Christ Mission School.',
            required: true,
            visible: true,
            width: 'half',
            options: ['Mirganj Chowk – Campus', 'Line Bazar – Purnea Court', 'Dhamdaha Road Corridor', 'Banmankhi Link Route'],
            validation: {},
            condition: {
              enabled: true,
              dependsOnFieldKey: 'transport_required',
              operator: 'equals',
              value: 'Yes',
            },
          },
          {
            id: 'fld-special-notes',
            key: 'medical_or_notes',
            type: 'textarea',
            label: 'Medical Allergies or Special Requests',
            placeholder: 'Mention any allergies, sibling studying at CMS, or scholarship inquiry (optional)',
            helperText: '',
            required: false,
            visible: true,
            width: 'full',
            validation: { maxLength: 400 },
          },
        ],
      },
    ],
    documents: [
      {
        id: 'doc-birth',
        key: 'doc_birth',
        label: 'Birth Certificate',
        description: 'Municipal or Hospital Birth Certificate copy',
        status: 'mandatory',
        maxSizeMb: 5,
        acceptedFormats: ['PDF', 'JPG', 'PNG'],
      },
      {
        id: 'doc-photo',
        key: 'doc_photo',
        label: 'Student Passport Photograph',
        description: 'Recent colour passport-size photo against light background',
        status: 'mandatory',
        maxSizeMb: 2,
        acceptedFormats: ['JPG', 'PNG'],
      },
      {
        id: 'doc-aadhaar',
        key: 'doc_aadhaar',
        label: 'Aadhaar / Government ID Proof',
        description: 'Student or Parent Aadhaar card copy',
        status: 'mandatory',
        maxSizeMb: 5,
        acceptedFormats: ['PDF', 'JPG', 'PNG'],
      },
      {
        id: 'doc-tc',
        key: 'doc_tc',
        label: 'Transfer Certificate (TC)',
        description: 'Required for admission into Class 2 and above',
        status: 'optional',
        maxSizeMb: 5,
        acceptedFormats: ['PDF', 'JPG', 'PNG'],
      },
      {
        id: 'doc-marksheet',
        key: 'doc_marksheet',
        label: 'Previous Class Marksheet / Report Card',
        description: 'Latest annual progress report from previous school',
        status: 'optional',
        maxSizeMb: 5,
        acceptedFormats: ['PDF', 'JPG', 'PNG'],
      },
    ],
    submission: {
      confirmationTitle: 'Admission Application Received!',
      confirmationMessage:
        'Thank you for applying to Christ Mission School, Purnea. Our Admissions Office has recorded your application and will contact you via phone/WhatsApp to confirm the document verification & family interaction slot.',
      paymentEnabled: true,
      defaultFeeAmount: 150,
      paymentGateway: 'all',
      paymentMethods: {
        razorpay: true,
        upi: true,
        qr: true,
        manualOffline: true,
      },
      upiId: 'cmsmirganj@sbi',
      paymentInstructions:
        'A non-refundable application processing fee is payable via UPI, QR Code, Razorpay / Card, or Net Banking upon submitting this form.',
    },
  };
  return session as unknown as AdmissionFormSession;
}

export const SEED_ADMISSIONS = [
  {
    "id": "CMS-2026-1001",
    "submittedAt": "2026-12-16T09:15:00.000Z",
    "status": "Pending",
    "student": {
      "fullName": "Aaradhya Sharma",
      "dob": "2016-08-12",
      "gender": "Female",
      "classApplying": "Class 5",
      "nationality": "Indian",
      "religion": "Hinduism",
      "bloodGroup": "B+",
      "aadhaar": "4821 9034 1122",
      "mobile": "",
      "photoUrl": "/assets/cms-students-hero.png"
    },
    "parent": {
      "fatherName": "Rajesh Sharma",
      "fatherOccupation": "Grain Merchant",
      "fatherQualification": "M.Com",
      "motherName": "Priya Sharma",
      "motherOccupation": "Homemaker",
      "motherQualification": "B.Ed",
      "phone": "+91 98765 43210",
      "alternatePhone": "+91 98765 01234",
      "email": "rajesh.sharma.purnea@example.com",
      "annualIncome": "₹5,00,000 – ₹10,00,000",
      "fatherPhotoUrl": "/assets/about-us-principal.png",
      "motherPhotoUrl": "/assets/careers-join-mentoring.png"
    },
    "address": {
      "street": "House No. 24, Lane 3, Mirganj Road",
      "city": "Purnea",
      "district": "Purnea",
      "state": "Bihar",
      "pin": "854304"
    },
    "previousSchool": {
      "name": "Bal Bharti Public School, Purnea",
      "board": "CBSE",
      "lastClass": "Class 4",
      "tcNo": "BBPS-2026-0418",
      "tcDate": "2026-03-31"
    },
    "payment": {
      "amount": 150,
      "currency": "INR",
      "status": "Paid",
      "method": "UPI",
      "reference": "TXN202612160047",
      "paidAt": "2026-12-16T09:16:12.000Z"
    },
    "documents": [
      {
        "id": "doc-1",
        "label": "Birth Certificate",
        "fileName": "aaradhya-birth-cert.pdf",
        "type": "application/pdf",
        "size": 184320,
        "url": "/assets/cms-admission-students.png"
      },
      {
        "id": "doc-2",
        "label": "Passport Photo",
        "fileName": "aaradhya-photo.png",
        "type": "image/png",
        "size": 92400,
        "url": "/assets/cms-students-hero.png"
      },
      {
        "id": "doc-3",
        "label": "Previous Report Card",
        "fileName": "class4-report-card.pdf",
        "type": "application/pdf",
        "size": 248000,
        "url": "/assets/academics-modern.png"
      }
    ],
    "notes": "Strong academic record (92% in Class 4). Parents requested school transport along Mirganj route.",
    "interview": null,
    "enquiryType": "Online Application",
    "auditLog": [
      {
        "id": "aud-init-CMS-2026-1001",
        "timestamp": "2026-12-16T09:15:00.000Z",
        "actorId": "system",
        "actorName": "Website Admission Portal",
        "actorRole": "admission_admin",
        "action": "Application Received",
        "details": "Online Application recorded for Class 5."
      }
    ]
  },
  {
    "id": "CMS-2026-1002",
    "submittedAt": "2026-12-15T14:40:00.000Z",
    "status": "Interview Scheduled",
    "student": {
      "fullName": "Rohan Kumar Verma",
      "dob": "2018-04-21",
      "gender": "Male",
      "classApplying": "Class 3",
      "nationality": "Indian",
      "religion": "Hinduism",
      "bloodGroup": "O+",
      "aadhaar": "7192 5401 3389",
      "mobile": "",
      "photoUrl": "/assets/cms-admission-students.png"
    },
    "parent": {
      "fatherName": "Sunil Kumar Verma",
      "fatherOccupation": "Bank Officer (SBI)",
      "fatherQualification": "B.Sc, MBA",
      "motherName": "Anjali Verma",
      "motherOccupation": "Government Teacher",
      "motherQualification": "M.A, B.Ed",
      "phone": "+91 94312 67890",
      "alternatePhone": "+91 94312 67891",
      "email": "sunil.verma.sbi@example.com",
      "annualIncome": "₹10,00,000 – ₹15,00,000"
    },
    "address": {
      "street": "Line Bazar, Near Kali Mandir",
      "city": "Purnea",
      "district": "Purnea",
      "state": "Bihar",
      "pin": "854301"
    },
    "previousSchool": {
      "name": "St. Xavier Junior Academy",
      "board": "CBSE",
      "lastClass": "Class 2",
      "tcNo": "SXJA-2026-119",
      "tcDate": "2026-04-02"
    },
    "payment": {
      "amount": 150,
      "currency": "INR",
      "status": "Paid",
      "method": "Card",
      "reference": "TXN202612150182",
      "paidAt": "2026-12-15T14:42:00.000Z"
    },
    "documents": [
      {
        "id": "doc-4",
        "label": "Birth Certificate",
        "fileName": "rohan-birth-cert.pdf",
        "type": "application/pdf",
        "size": 142000,
        "url": "/assets/cms-admission-classroom.png"
      },
      {
        "id": "doc-5",
        "label": "Passport Photo",
        "fileName": "rohan-photo.png",
        "type": "image/png",
        "size": 84000,
        "url": "/assets/cms-students-hero.png"
      },
      {
        "id": "doc-6",
        "label": "Report Card",
        "fileName": "rohan-class2-marks.png",
        "type": "image/png",
        "size": 196000,
        "url": "/assets/academics-hero.png"
      }
    ],
    "notes": "Both parents confirmed attendance for the morning interaction session.",
    "interview": {
      "date": "2026-12-21",
      "time": "10:30",
      "location": "Principal Office, Admin Block",
      "interviewer": "Principal Rev. Thomas Mathew"
    },
    "enquiryType": "Online Application",
    "auditLog": [
      {
        "id": "aud-init-CMS-2026-1002",
        "timestamp": "2026-12-15T14:40:00.000Z",
        "actorId": "system",
        "actorName": "Website Admission Portal",
        "actorRole": "admission_admin",
        "action": "Application Received",
        "details": "Online Application recorded for Class 3."
      }
    ]
  },
  {
    "id": "CMS-2026-1003",
    "submittedAt": "2026-12-14T11:20:00.000Z",
    "status": "Approved",
    "student": {
      "fullName": "Grace Mary Tigga",
      "dob": "2021-01-14",
      "gender": "Female",
      "classApplying": "Nursery",
      "nationality": "Indian",
      "religion": "Christianity",
      "bloodGroup": "A+",
      "aadhaar": "3319 8820 4415",
      "mobile": "",
      "photoUrl": "/assets/life-at-cms-values.png"
    },
    "parent": {
      "fatherName": "Samuel Tigga",
      "fatherOccupation": "NGO Coordinator",
      "fatherQualification": "M.S.W",
      "motherName": "Martha Tigga",
      "motherOccupation": "Staff Nurse",
      "motherQualification": "B.Sc Nursing",
      "phone": "+91 87893 11204",
      "alternatePhone": "+91 77829 44120",
      "email": "samuel.tigga@example.com",
      "annualIncome": "₹5,00,000 – ₹10,00,000"
    },
    "address": {
      "street": "Mission Compound, Mirganj",
      "city": "Purnea",
      "district": "Purnea",
      "state": "Bihar",
      "pin": "854304"
    },
    "previousSchool": {
      "name": "First-time School Entrant",
      "board": "N/A",
      "lastClass": "None",
      "tcNo": "",
      "tcDate": ""
    },
    "payment": {
      "amount": 150,
      "currency": "INR",
      "status": "Paid",
      "method": "UPI",
      "reference": "TXN202612140095",
      "paidAt": "2026-12-14T11:22:00.000Z"
    },
    "documents": [
      {
        "id": "doc-7",
        "label": "Birth Certificate",
        "fileName": "grace-birth-cert.pdf",
        "type": "application/pdf",
        "size": 121000,
        "url": "/assets/life-at-cms-values.png"
      },
      {
        "id": "doc-8",
        "label": "Passport Photo",
        "fileName": "grace-passport.png",
        "type": "image/png",
        "size": 78000,
        "url": "/assets/cms-admission-students.png"
      }
    ],
    "notes": "Enrolled for 2026-27 Nursery Batch A. Admission fee receipt issued.",
    "interview": {
      "date": "2026-12-15",
      "time": "09:30",
      "location": "Kindergarten Wing",
      "interviewer": "Mrs. Rebecca Joseph"
    },
    "enquiryType": "Online Application",
    "auditLog": [
      {
        "id": "aud-init-CMS-2026-1003",
        "timestamp": "2026-12-14T11:20:00.000Z",
        "actorId": "system",
        "actorName": "Website Admission Portal",
        "actorRole": "admission_admin",
        "action": "Application Received",
        "details": "Online Application recorded for Nursery."
      }
    ]
  },
  {
    "id": "CMS-2026-1004",
    "submittedAt": "2026-12-12T16:05:00.000Z",
    "status": "Under Review",
    "student": {
      "fullName": "Mohammad Faizan Alam",
      "dob": "2014-11-03",
      "gender": "Male",
      "classApplying": "Class 7",
      "nationality": "Indian",
      "religion": "Islam",
      "bloodGroup": "AB+",
      "aadhaar": "9045 2198 6654",
      "mobile": ""
    },
    "parent": {
      "fatherName": "Md. Tariq Alam",
      "fatherOccupation": "Civil Contractor",
      "fatherQualification": "B.Tech Civil",
      "motherName": "Shabana Khatoon",
      "motherOccupation": "Homemaker",
      "motherQualification": "B.A",
      "phone": "+91 91234 55678",
      "alternatePhone": "",
      "email": "tariq.alam.purnea@example.com",
      "annualIncome": "₹5,00,000 – ₹10,00,000"
    },
    "address": {
      "street": "Bhatta Bazar, Ward 14",
      "city": "Purnea",
      "district": "Purnea",
      "state": "Bihar",
      "pin": "854301"
    },
    "previousSchool": {
      "name": "Millia Convent English School",
      "board": "CBSE",
      "lastClass": "Class 6",
      "tcNo": "MCES-2026-309",
      "tcDate": "2026-03-29"
    },
    "payment": {
      "amount": 150,
      "currency": "INR",
      "status": "Paid",
      "method": "Net Banking",
      "reference": "TXN202612120312",
      "paidAt": "2026-12-12T16:07:30.000Z"
    },
    "documents": [
      {
        "id": "doc-9",
        "label": "Birth Certificate",
        "fileName": "faizan-birth.pdf",
        "type": "application/pdf",
        "size": 154000,
        "url": "/assets/academics-hero.png"
      },
      {
        "id": "doc-10",
        "label": "Passport Photo",
        "fileName": "faizan-photo.png",
        "type": "image/png",
        "size": 88000,
        "url": "/assets/life-at-cms-sports.png"
      },
      {
        "id": "doc-11",
        "label": "Report Card",
        "fileName": "faizan-class6-report.pdf",
        "type": "application/pdf",
        "size": 210000,
        "url": "/assets/academics-modern.png"
      }
    ],
    "notes": "Transfer Certificate verification pending from previous school registrar.",
    "interview": null,
    "enquiryType": "Online Application",
    "auditLog": [
      {
        "id": "aud-init-CMS-2026-1004",
        "timestamp": "2026-12-12T16:05:00.000Z",
        "actorId": "system",
        "actorName": "Website Admission Portal",
        "actorRole": "admission_admin",
        "action": "Application Received",
        "details": "Online Application recorded for Class 7."
      }
    ]
  },
  {
    "id": "CMS-2026-1005",
    "submittedAt": "2026-12-10T08:50:00.000Z",
    "status": "Approved",
    "student": {
      "fullName": "Ananya Kumari Jha",
      "dob": "2019-06-27",
      "gender": "Female",
      "classApplying": "UKG",
      "nationality": "Indian",
      "religion": "Hinduism",
      "bloodGroup": "O-",
      "aadhaar": "6102 3948 7731",
      "mobile": ""
    },
    "parent": {
      "fatherName": "Prakash Jha",
      "fatherOccupation": "Advocate, District Court",
      "fatherQualification": "LL.B",
      "motherName": "Meenakshi Jha",
      "motherOccupation": "Pharmacist",
      "motherQualification": "B.Pharm",
      "phone": "+91 99340 88219",
      "alternatePhone": "",
      "email": "adv.prakashjha@example.com",
      "annualIncome": "₹5,00,000 – ₹10,00,000"
    },
    "address": {
      "street": "Court Station Road, Purnea",
      "city": "Purnea",
      "district": "Purnea",
      "state": "Bihar",
      "pin": "854301"
    },
    "previousSchool": {
      "name": "Little Angels Preschool",
      "board": "State",
      "lastClass": "LKG",
      "tcNo": "",
      "tcDate": ""
    },
    "payment": {
      "amount": 150,
      "currency": "INR",
      "status": "Paid",
      "method": "UPI",
      "reference": "TXN202612100021",
      "paidAt": "2026-12-10T08:51:40.000Z"
    },
    "documents": [
      {
        "id": "doc-12",
        "label": "Birth Certificate",
        "fileName": "ananya-dob.pdf",
        "type": "application/pdf",
        "size": 112000,
        "url": "/assets/cms-admission-students.png"
      },
      {
        "id": "doc-13",
        "label": "Passport Photo",
        "fileName": "ananya-photo.png",
        "type": "image/png",
        "size": 79000,
        "url": "/assets/cms-students-hero.png"
      }
    ],
    "notes": "Approved and assigned to UKG Section B. Uniform sizing completed.",
    "interview": {
      "date": "2026-12-12",
      "time": "11:00",
      "location": "Admissions Hall",
      "interviewer": "Mrs. Rebecca Joseph"
    },
    "enquiryType": "Walk-in Enquiry",
    "auditLog": [
      {
        "id": "aud-init-CMS-2026-1005",
        "timestamp": "2026-12-10T08:50:00.000Z",
        "actorId": "system",
        "actorName": "Front Desk",
        "actorRole": "admission_admin",
        "action": "Application Received",
        "details": "Walk-in Enquiry recorded for UKG."
      }
    ]
  },
  {
    "id": "CMS-2026-1006",
    "submittedAt": "2026-12-08T13:10:00.000Z",
    "status": "Interview Scheduled",
    "student": {
      "fullName": "Daniel Soren",
      "dob": "2015-02-19",
      "gender": "Male",
      "classApplying": "Class 6",
      "nationality": "Indian",
      "religion": "Christianity",
      "bloodGroup": "A+",
      "aadhaar": "5510 4429 8872",
      "mobile": ""
    },
    "parent": {
      "fatherName": "Joseph Soren",
      "fatherOccupation": "Agricultural Officer",
      "fatherQualification": "B.Sc Agriculture",
      "motherName": "Esther Soren",
      "motherOccupation": "Social Worker",
      "motherQualification": "B.A",
      "phone": "+91 82104 99310",
      "alternatePhone": "",
      "email": "joseph.soren@example.com",
      "annualIncome": "₹5,00,000 – ₹10,00,000"
    },
    "address": {
      "street": "Dhamdaha Road, Mirganj",
      "city": "Mirganj",
      "district": "Purnea",
      "state": "Bihar",
      "pin": "854304"
    },
    "previousSchool": {
      "name": "Don Bosco Mission School, Katihar",
      "board": "ICSE",
      "lastClass": "Class 5",
      "tcNo": "DBMS-2026-084",
      "tcDate": "2026-03-30"
    },
    "payment": {
      "amount": 150,
      "currency": "INR",
      "status": "Paid",
      "method": "UPI",
      "reference": "TXN202612080205",
      "paidAt": "2026-12-08T13:12:00.000Z"
    },
    "documents": [
      {
        "id": "doc-14",
        "label": "Birth Certificate",
        "fileName": "daniel-birth.pdf",
        "type": "application/pdf",
        "size": 164000,
        "url": "/assets/our-mission-community.png"
      },
      {
        "id": "doc-15",
        "label": "Passport Photo",
        "fileName": "daniel-photo.png",
        "type": "image/png",
        "size": 89000,
        "url": "/assets/life-at-cms-activities.png"
      },
      {
        "id": "doc-16",
        "label": "Report Card",
        "fileName": "daniel-class5-report.pdf",
        "type": "application/pdf",
        "size": 229000,
        "url": "/assets/academics-modern.png"
      }
    ],
    "notes": "Excellent English and Mathematics aptitude. Scheduled entrance interaction.",
    "interview": {
      "date": "2026-12-22",
      "time": "11:30",
      "location": "Academic Block Room 104",
      "interviewer": "Mr. David Kerketta"
    },
    "enquiryType": "Online Application",
    "auditLog": [
      {
        "id": "aud-init-CMS-2026-1006",
        "timestamp": "2026-12-08T13:10:00.000Z",
        "actorId": "system",
        "actorName": "Website Admission Portal",
        "actorRole": "admission_admin",
        "action": "Application Received",
        "details": "Online Application recorded for Class 6."
      }
    ]
  },
  {
    "id": "CMS-2026-1007",
    "submittedAt": "2026-12-05T10:30:00.000Z",
    "status": "Rejected",
    "student": {
      "fullName": "Vikramaditya Singh",
      "dob": "2012-07-09",
      "gender": "Male",
      "classApplying": "Class 8",
      "nationality": "Indian",
      "religion": "Hinduism",
      "bloodGroup": "B-",
      "aadhaar": "8204 1192 5530",
      "mobile": ""
    },
    "parent": {
      "fatherName": "Devendra Singh",
      "fatherOccupation": "Transport Business",
      "fatherQualification": "B.A",
      "motherName": "Kavita Devi",
      "motherOccupation": "Homemaker",
      "motherQualification": "12th Pass",
      "phone": "+91 70042 33891",
      "alternatePhone": "",
      "email": "devendra.singh.bi@example.com",
      "annualIncome": "₹2,00,000 – ₹5,00,000"
    },
    "address": {
      "street": "Banmankhi Bazaar",
      "city": "Banmankhi",
      "district": "Purnea",
      "state": "Bihar",
      "pin": "854202"
    },
    "previousSchool": {
      "name": "Saraswati Vidya Mandir",
      "board": "BSEB",
      "lastClass": "Class 7",
      "tcNo": "",
      "tcDate": ""
    },
    "payment": {
      "amount": 150,
      "currency": "INR",
      "status": "Paid",
      "method": "Wallet",
      "reference": "TXN202612050088",
      "paidAt": "2026-12-05T10:32:00.000Z"
    },
    "documents": [
      {
        "id": "doc-17",
        "label": "Birth Certificate",
        "fileName": "vikram-birth.pdf",
        "type": "application/pdf",
        "size": 130000,
        "url": "/assets/cms-admission-classroom.png"
      }
    ],
    "notes": "Class 8 seats currently at capacity for 2026-27 session. Waitlist notice sent.",
    "interview": null,
    "enquiryType": "Online Application",
    "auditLog": [
      {
        "id": "aud-init-CMS-2026-1007",
        "timestamp": "2026-12-05T10:30:00.000Z",
        "actorId": "system",
        "actorName": "Website Admission Portal",
        "actorRole": "admission_admin",
        "action": "Application Received",
        "details": "Online Application recorded for Class 8."
      }
    ]
  },
  {
    "id": "CMS-2026-1008",
    "submittedAt": "2026-12-01T15:18:00.000Z",
    "status": "Approved",
    "student": {
      "fullName": "Shreya Kumari Mandal",
      "dob": "2020-09-18",
      "gender": "Female",
      "classApplying": "LKG",
      "nationality": "Indian",
      "religion": "Hinduism",
      "bloodGroup": "O+",
      "aadhaar": "4490 7712 3018",
      "mobile": ""
    },
    "parent": {
      "fatherName": "Santosh Mandal",
      "fatherOccupation": "Railway Technician",
      "fatherQualification": "Diploma Mech.",
      "motherName": "Rekha Mandal",
      "motherOccupation": "Tailoring Entrepreneur",
      "motherQualification": "B.A",
      "phone": "+91 95701 44290",
      "alternatePhone": "",
      "email": "santosh.mandal.rail@example.com",
      "annualIncome": "₹2,00,000 – ₹5,00,000"
    },
    "address": {
      "street": "Railway Colony Quarter 12B",
      "city": "Purnea",
      "district": "Purnea",
      "state": "Bihar",
      "pin": "854301"
    },
    "previousSchool": {
      "name": "CMS Playgroup",
      "board": "N/A",
      "lastClass": "Nursery",
      "tcNo": "",
      "tcDate": ""
    },
    "payment": {
      "amount": 150,
      "currency": "INR",
      "status": "Paid",
      "method": "UPI",
      "reference": "TXN202612010411",
      "paidAt": "2026-12-01T15:20:00.000Z"
    },
    "documents": [
      {
        "id": "doc-18",
        "label": "Birth Certificate",
        "fileName": "shreya-birth.pdf",
        "type": "application/pdf",
        "size": 118000,
        "url": "/assets/cms-admission-students.png"
      },
      {
        "id": "doc-19",
        "label": "Passport Photo",
        "fileName": "shreya-photo.png",
        "type": "image/png",
        "size": 81000,
        "url": "/assets/cms-students-hero.png"
      }
    ],
    "notes": "Enrolled. Sibling discount applied per school policy.",
    "interview": {
      "date": "2026-12-04",
      "time": "10:00",
      "location": "Kindergarten Wing",
      "interviewer": "Mrs. Rebecca Joseph"
    },
    "enquiryType": "Online Application",
    "auditLog": [
      {
        "id": "aud-init-CMS-2026-1008",
        "timestamp": "2026-12-01T15:18:00.000Z",
        "actorId": "system",
        "actorName": "Website Admission Portal",
        "actorRole": "admission_admin",
        "action": "Application Received",
        "details": "Online Application recorded for LKG."
      }
    ]
  },
  {
    "id": "CMS-2026-1009",
    "submittedAt": "2026-11-24T09:45:00.000Z",
    "status": "Pending",
    "student": {
      "fullName": "Ishaan Raj Kashyap",
      "dob": "2017-12-05",
      "gender": "Male",
      "classApplying": "Class 4",
      "nationality": "Indian",
      "religion": "Hinduism",
      "bloodGroup": "A-",
      "aadhaar": "7823 1140 9982",
      "mobile": ""
    },
    "parent": {
      "fatherName": "Manoj Kashyap",
      "fatherOccupation": "Medical Representative",
      "fatherQualification": "B.Sc",
      "motherName": "Pooja Kashyap",
      "motherOccupation": "Homemaker",
      "motherQualification": "B.Com",
      "phone": "+91 80840 19283",
      "alternatePhone": "",
      "email": "manoj.kashyap.mr@example.com",
      "annualIncome": "₹2,00,000 – ₹5,00,000"
    },
    "address": {
      "street": "Madhubani Bazar, Purnea",
      "city": "Purnea",
      "district": "Purnea",
      "state": "Bihar",
      "pin": "854301"
    },
    "previousSchool": {
      "name": "Bright Career Public School",
      "board": "CBSE",
      "lastClass": "Class 3",
      "tcNo": "BCPS-2026-221",
      "tcDate": "2026-04-01"
    },
    "payment": {
      "amount": 150,
      "currency": "INR",
      "status": "Paid",
      "method": "UPI",
      "reference": "TXN202611240071",
      "paidAt": "2026-11-24T09:47:00.000Z"
    },
    "documents": [
      {
        "id": "doc-20",
        "label": "Birth Certificate",
        "fileName": "ishaan-birth.pdf",
        "type": "application/pdf",
        "size": 149000,
        "url": "/assets/cms-admission-classroom.png"
      },
      {
        "id": "doc-21",
        "label": "Passport Photo",
        "fileName": "ishaan-photo.png",
        "type": "image/png",
        "size": 87000,
        "url": "/assets/cms-students-hero.png"
      },
      {
        "id": "doc-22",
        "label": "Report Card",
        "fileName": "ishaan-class3.pdf",
        "type": "application/pdf",
        "size": 199000,
        "url": "/assets/academics-hero.png"
      }
    ],
    "notes": "Awaiting initial document screening by Admissions Office.",
    "interview": null,
    "enquiryType": "Phone / WhatsApp Enquiry",
    "auditLog": [
      {
        "id": "aud-init-CMS-2026-1009",
        "timestamp": "2026-11-24T09:45:00.000Z",
        "actorId": "system",
        "actorName": "Front Desk",
        "actorRole": "admission_admin",
        "action": "Application Received",
        "details": "Phone / WhatsApp Enquiry recorded for Class 4."
      }
    ]
  },
  {
    "id": "CMS-2026-1010",
    "submittedAt": "2026-11-18T12:12:00.000Z",
    "status": "Under Review",
    "student": {
      "fullName": "Niharika Kumari",
      "dob": "2018-10-10",
      "gender": "Female",
      "classApplying": "Class 2",
      "nationality": "Indian",
      "religion": "Hinduism",
      "bloodGroup": "B+",
      "aadhaar": "5190 6623 1147",
      "mobile": ""
    },
    "parent": {
      "fatherName": "Ramesh Prasad Yadav",
      "fatherOccupation": "Hardware Store Owner",
      "fatherQualification": "B.Com",
      "motherName": "Suman Devi",
      "motherOccupation": "Homemaker",
      "motherQualification": "B.A",
      "phone": "+91 97081 66452",
      "alternatePhone": "",
      "email": "ramesh.yadav.mirganj@example.com",
      "annualIncome": "₹5,00,000 – ₹10,00,000"
    },
    "address": {
      "street": "Main Chowk, Mirganj",
      "city": "Mirganj",
      "district": "Purnea",
      "state": "Bihar",
      "pin": "854304"
    },
    "previousSchool": {
      "name": "Vidya Vihar Primary School",
      "board": "CBSE",
      "lastClass": "Class 1",
      "tcNo": "VVPS-2026-067",
      "tcDate": "2026-03-28"
    },
    "payment": {
      "amount": 150,
      "currency": "INR",
      "status": "Paid",
      "method": "Card",
      "reference": "TXN202611180159",
      "paidAt": "2026-11-18T12:14:00.000Z"
    },
    "documents": [
      {
        "id": "doc-23",
        "label": "Birth Certificate",
        "fileName": "niharika-dob.pdf",
        "type": "application/pdf",
        "size": 138000,
        "url": "/assets/life-at-cms-activities.png"
      },
      {
        "id": "doc-24",
        "label": "Passport Photo",
        "fileName": "niharika-photo.png",
        "type": "image/png",
        "size": 91000,
        "url": "/assets/cms-students-hero.png"
      }
    ],
    "notes": "Parent requested call back to clarify quarterly fee schedule.",
    "interview": null,
    "enquiryType": "Online Application",
    "auditLog": [
      {
        "id": "aud-init-CMS-2026-1010",
        "timestamp": "2026-11-18T12:12:00.000Z",
        "actorId": "system",
        "actorName": "Website Admission Portal",
        "actorRole": "admission_admin",
        "action": "Application Received",
        "details": "Online Application recorded for Class 2."
      }
    ]
  }
] as unknown as Admission[];

export const SEED_MEDIA = [
  {
    "id": "med-1",
    "title": "CMS Students Campus Hero",
    "altText": "Christ Mission School students in uniform on campus",
    "caption": "Morning assembly and campus spirit at Purnea campus",
    "type": "image",
    "source": "local",
    "url": "/assets/cms-students-hero.png",
    "thumbnailUrl": "/assets/cms-students-hero.png",
    "mimeType": "image/png",
    "size": 642000,
    "category": "Campus",
    "showOnWebsite": true,
    "uploadedAt": "2026-11-10T09:00:00.000Z"
  },
  {
    "id": "med-2",
    "title": "School Main Building Exterior",
    "altText": "Christ Mission School main building in Mirganj, Purnea",
    "caption": "India Mission Campus main academic block",
    "type": "image",
    "source": "local",
    "url": "/assets/campus-real-hero.jpg",
    "thumbnailUrl": "/assets/campus-real-hero.jpg",
    "mimeType": "image/jpeg",
    "size": 498000,
    "category": "Campus",
    "showOnWebsite": true,
    "uploadedAt": "2026-11-12T10:30:00.000Z"
  },
  {
    "id": "med-3",
    "title": "Principal Portrait & Welcome",
    "altText": "Principal of Christ Mission School greeting students",
    "caption": "Leadership rooted in compassion and academic discipline",
    "type": "image",
    "source": "local",
    "url": "/assets/about-us-principal.png",
    "thumbnailUrl": "/assets/about-us-principal.png",
    "mimeType": "image/png",
    "size": 512000,
    "category": "Campus",
    "showOnWebsite": true,
    "uploadedAt": "2026-11-14T11:15:00.000Z"
  },
  {
    "id": "med-4",
    "title": "Interactive Classroom Learning",
    "altText": "Students learning in a bright modern classroom",
    "caption": "Engaged primary and middle-school instruction",
    "type": "image",
    "source": "local",
    "url": "/assets/cms-admission-classroom.png",
    "thumbnailUrl": "/assets/cms-admission-classroom.png",
    "mimeType": "image/png",
    "size": 586000,
    "category": "Classroom",
    "showOnWebsite": true,
    "uploadedAt": "2026-11-16T08:45:00.000Z"
  },
  {
    "id": "med-5",
    "title": "Annual Sports Day Athletics",
    "altText": "Students participating in track and field events on Sports Day",
    "caption": "House relay and athletics finals on the main sports ground",
    "type": "image",
    "source": "local",
    "url": "/assets/life-at-cms-sports.png",
    "thumbnailUrl": "/assets/life-at-cms-sports.png",
    "mimeType": "image/png",
    "size": 620000,
    "category": "Sports Day",
    "showOnWebsite": true,
    "uploadedAt": "2026-11-20T14:00:00.000Z"
  },
  {
    "id": "med-6",
    "title": "Co-Curricular Cultural Activities",
    "altText": "Students performing arts and cultural activities at CMS",
    "caption": "Music, art, and cultural showcase during Annual Function",
    "type": "image",
    "source": "local",
    "url": "/assets/life-at-cms-activities.png",
    "thumbnailUrl": "/assets/life-at-cms-activities.png",
    "mimeType": "image/png",
    "size": 590000,
    "category": "Annual Function",
    "showOnWebsite": true,
    "uploadedAt": "2026-11-25T16:10:00.000Z"
  },
  {
    "id": "med-7",
    "title": "Modern Academics & STEM Lab",
    "altText": "Students exploring science and modern learning materials",
    "caption": "Hands-on STEM and foundational numeracy programs",
    "type": "image",
    "source": "local",
    "url": "/assets/academics-modern.png",
    "thumbnailUrl": "/assets/academics-modern.png",
    "mimeType": "image/png",
    "size": 540000,
    "category": "Classroom",
    "showOnWebsite": true,
    "uploadedAt": "2026-11-28T09:20:00.000Z"
  },
  {
    "id": "med-8",
    "title": "Community Outreach in Purnea",
    "altText": "Christ Mission School community fellowship and outreach program",
    "caption": "Serving families across Mirganj and Purnea district",
    "type": "image",
    "source": "local",
    "url": "/assets/our-mission-community.png",
    "thumbnailUrl": "/assets/our-mission-community.png",
    "mimeType": "image/png",
    "size": 615000,
    "category": "Events",
    "showOnWebsite": true,
    "uploadedAt": "2026-12-01T10:00:00.000Z"
  },
  {
    "id": "med-9",
    "title": "Dedicated Faculty Mentoring",
    "altText": "Teacher guiding young learners at Christ Mission School",
    "caption": "Personal mentorship for every student from Nursery to Class 8",
    "type": "image",
    "source": "local",
    "url": "/assets/careers-join-mentoring.png",
    "thumbnailUrl": "/assets/careers-join-mentoring.png",
    "mimeType": "image/png",
    "size": 472000,
    "category": "Classroom",
    "showOnWebsite": true,
    "uploadedAt": "2026-12-03T11:45:00.000Z"
  },
  {
    "id": "med-10",
    "title": "Admissions Collaborative Study",
    "altText": "Two students studying together with notebooks",
    "caption": "Peer learning and joyous discovery in every grade",
    "type": "image",
    "source": "local",
    "url": "/assets/cms-admission-students.png",
    "thumbnailUrl": "/assets/cms-admission-students.png",
    "mimeType": "image/png",
    "size": 534000,
    "category": "Classroom",
    "showOnWebsite": true,
    "uploadedAt": "2026-12-05T15:30:00.000Z"
  },
  {
    "id": "med-11",
    "title": "Christ Mission School — Campus Tour & Vision",
    "altText": "YouTube video showcasing Christ Mission School Purnea campus",
    "caption": "Official campus walkthrough and parent testimonials",
    "type": "video",
    "source": "youtube",
    "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "embedUrl": "https://www.youtube.com/embed/dQw4w9WgXcQ",
    "thumbnailUrl": "/assets/homepage-hero-school.png",
    "mimeType": "video/youtube",
    "size": 0,
    "category": "Campus",
    "showOnWebsite": true,
    "uploadedAt": "2026-12-08T12:00:00.000Z"
  },
  {
    "id": "med-12",
    "title": "Annual Day Celebration Highlights 2026",
    "altText": "Highlights video from Christ Mission School Annual Function",
    "caption": "Choir, cultural dances, and academic award ceremony",
    "type": "video",
    "source": "youtube",
    "url": "https://www.youtube.com/watch?v=ScMzIvxBSi4",
    "embedUrl": "https://www.youtube.com/embed/ScMzIvxBSi4",
    "thumbnailUrl": "/assets/life-at-cms-hero.png",
    "mimeType": "video/youtube",
    "size": 0,
    "category": "Annual Function",
    "showOnWebsite": true,
    "uploadedAt": "2026-12-10T17:00:00.000Z"
  }
] as unknown as MediaAsset[];

export const SEED_NEWS = [
  {
    "id": "news-1",
    "title": "Admissions Open for Academic Session 2026–27 (Nursery to Class 8)",
    "slug": "admissions-open-academic-session-2026-27",
    "excerpt": "Online and campus registration forms are now available for Nursery through Class 8. Limited seats available across primary and middle grades.",
    "content": "<h2>Welcome to Christ Mission School, Purnea</h2><p>We are delighted to announce that admissions for the <strong>2026–27 academic session</strong> are officially open from Nursery to Class 8.</p><ul><li>Value-based holistic curriculum with English medium instruction</li><li>Experienced, compassionate educators focused on every child</li><li>Affordable fee structure and safe Mirganj campus environment</li></ul><blockquote>\"Train up a child in the way he should go; even when he is old he will not depart from it.\"</blockquote><p>Parents may apply directly online via the Admissions page or visit the school office Monday to Saturday, 8:30 AM – 2:00 PM.</p>",
    "category": "Academic",
    "status": "Published",
    "coverImage": "/assets/cms-students-hero.png",
    "publishDate": "2026-12-15",
    "expiryDate": "2027-04-30",
    "pinToTicker": true,
    "featured": true,
    "author": "Admissions Office",
    "updatedAt": "2026-12-15T10:00:00.000Z"
  },
  {
    "id": "news-2",
    "title": "Annual Sports Day 2026 — Champions & House Trophy Results",
    "slug": "annual-sports-day-2026-results",
    "excerpt": "Over 450 students competed in track races, relay events, and march-past parades celebrating teamwork and sportsmanship.",
    "content": "<h2>A Day of Energy, Discipline & Joy</h2><p>Our Annual Sports Meet took place on the India Mission Campus grounds with enthusiastic participation from all four school houses.</p><p><strong>Grace House</strong> lifted the Overall Championship Trophy, while <strong>Hope House</strong> won Best March-Past Discipline.</p>",
    "category": "Sports",
    "status": "Published",
    "coverImage": "/assets/life-at-cms-sports.png",
    "publishDate": "2026-12-10",
    "expiryDate": "",
    "pinToTicker": false,
    "featured": true,
    "author": "Sports Department",
    "updatedAt": "2026-12-10T16:30:00.000Z"
  },
  {
    "id": "news-3",
    "title": "Christmas & Winter Vacation Circular — School Timings Update",
    "slug": "christmas-winter-vacation-circular-2026",
    "excerpt": "Important circular regarding Christmas celebration on December 23 and winter recess schedule through January 4.",
    "content": "<p>Dear Parents and Guardians,</p><p>Christ Mission School will celebrate the <strong>Annual Christmas Carol & Nativity Program</strong> on Wednesday, 23 December 2026 from 9:30 AM to 12:30 PM. All parents are warmly invited.</p><p>Winter break runs from 24 December 2026 to 4 January 2027. Classes resume on 5 January 2027 at 9:00 AM.</p>",
    "category": "Holiday",
    "status": "Published",
    "coverImage": "/assets/life-at-cms-activities.png",
    "publishDate": "2026-12-14",
    "expiryDate": "2027-01-06",
    "pinToTicker": true,
    "featured": false,
    "author": "Principal Office",
    "updatedAt": "2026-12-14T11:00:00.000Z"
  },
  {
    "id": "news-4",
    "title": "Parent–Teacher Fellowship & Term II Progress Review",
    "slug": "parent-teacher-fellowship-term-2",
    "excerpt": "Individual student progress folders and Term II assessment reports will be shared with parents on Saturday, January 16.",
    "content": "<p>We invite all parents to meet class teachers and review academic milestones, reading progress, and character growth plans for the upcoming term.</p>",
    "category": "Circular",
    "status": "Scheduled",
    "coverImage": "/assets/cms-admission-classroom.png",
    "publishDate": "2027-01-08",
    "expiryDate": "2027-01-17",
    "pinToTicker": false,
    "featured": false,
    "author": "Academic Coordinator",
    "updatedAt": "2026-12-16T09:10:00.000Z"
  },
  {
    "id": "news-5",
    "title": "Science & Values Exhibition — Student Registration Draft",
    "slug": "science-values-exhibition-2027",
    "excerpt": "Students from Classes 3 to 8 can submit project proposals on sustainable farming, clean water, and community innovation.",
    "content": "<p>Draft announcement for the upcoming February Science & Values Exhibition. Team mentors to be finalized by department heads.</p>",
    "category": "Event",
    "status": "Draft",
    "coverImage": "/assets/academics-modern.png",
    "publishDate": "2027-02-01",
    "expiryDate": "",
    "pinToTicker": false,
    "featured": false,
    "author": "Science Faculty",
    "updatedAt": "2026-12-17T08:00:00.000Z"
  }
] as unknown as NewsPost[];

export const SEED_SOCIAL = {
  "platforms": {
    "instagram": {
      "enabled": true,
      "url": "https://www.instagram.com/christmissionschool",
      "username": "@christmissionschool",
      "embedEnabled": false,
      "embedCode": "",
      "placements": {
        "header": false,
        "footer": true,
        "contact": true
      }
    },
    "whatsapp": {
      "enabled": true,
      "phone": "+918789382907",
      "greeting": "Hello Christ Mission School, I have an inquiry regarding admissions.",
      "floatingEnabled": true,
      "floatingPosition": "bottom-right",
      "placements": {
        "header": false,
        "footer": true,
        "contact": true
      }
    },
    "facebook": {
      "enabled": true,
      "url": "https://www.facebook.com/christmissionschoolpurnea",
      "pageName": "Christ Mission School, Purnea",
      "embedEnabled": false,
      "placements": {
        "header": false,
        "footer": true,
        "contact": true
      }
    },
    "youtube": {
      "enabled": true,
      "url": "https://www.youtube.com/@christmission2488",
      "placements": {
        "header": false,
        "footer": true,
        "contact": true
      }
    },
    "twitter": {
      "enabled": false,
      "url": "https://x.com/cms_purnea",
      "placements": {
        "header": false,
        "footer": false,
        "contact": false
      }
    },
    "linkedin": {
      "enabled": false,
      "url": "https://www.linkedin.com/school/christ-mission-school-purnea",
      "placements": {
        "header": false,
        "footer": false,
        "contact": false
      }
    }
  },
  "customLinks": [
    {
      "id": "custom-1",
      "label": "Parent Portal App (Play Store)",
      "url": "https://play.google.com/store",
      "icon": "smartphone",
      "enabled": false,
      "placements": {
        "header": false,
        "footer": true,
        "contact": true
      }
    }
  ],
  "updatedAt": "2026-12-16T12:00:00.000Z"
} as unknown as SocialLinkConfig;

export const SEED_PAGES = {
  "home": {
    "slug": "home",
    "title": "Home",
    "route": "/index.html",
    "lastSavedAt": "2026-12-16T12:00:00.000Z",
    "lastPublishedAt": "2026-12-16T12:00:00.000Z",
    "status": "Published",
    "blocks": [
      {
        "id": "blk-home-hero",
        "type": "hero",
        "name": "Hero Banner",
        "hidden": false,
        "visibility": {
          "desktop": true,
          "tablet": true,
          "mobile": true
        },
        "content": {
          "eyebrow": "BUILDING FUTURES THROUGH EDUCATION",
          "heading": "Moulding Lives With Values And Vision",
          "subheading": "Providing quality faith-based education and creating opportunities for learning, growth, and leadership in Purnea, Bihar.",
          "ctaLabel": "ADMISSIONS OPEN 2026–27",
          "ctaHref": "/admissions.html",
          "secondaryCtaLabel": "EXPLORE CAMPUS",
          "secondaryCtaHref": "/about-us.html",
          "imageUrl": "/assets/cms-students-hero.png"
        },
        "style": {
          "fontFamily": "Cormorant Garamond",
          "fontSize": "42px",
          "fontWeight": "700",
          "textColor": "#FFFFFF",
          "backgroundColor": "#1E3A5F",
          "backgroundGradient": "linear-gradient(135deg, #1E3A5F 0%, #10233D 100%)",
          "paddingY": 56,
          "paddingX": 40,
          "marginY": 0,
          "borderRadius": 16,
          "shadow": "md",
          "alignment": "left"
        }
      },
      {
        "id": "blk-home-stats",
        "type": "stats",
        "name": "School Highlights Counter",
        "hidden": false,
        "visibility": {
          "desktop": true,
          "tablet": true,
          "mobile": true
        },
        "content": {
          "heading": "Christ Mission School at a Glance",
          "items": [
            {
              "value": "650+",
              "label": "Enrolled Students"
            },
            {
              "value": "35+",
              "label": "Dedicated Educators"
            },
            {
              "value": "100%",
              "label": "Holistic Value Focus"
            },
            {
              "value": "Nursery–8",
              "label": "Grades Offered"
            }
          ]
        },
        "style": {
          "fontFamily": "Inter",
          "fontSize": "16px",
          "fontWeight": "600",
          "textColor": "#1E3A5F",
          "backgroundColor": "#FFFFFF",
          "paddingY": 36,
          "paddingX": 32,
          "marginY": 16,
          "borderRadius": 16,
          "shadow": "sm",
          "alignment": "center"
        }
      },
      {
        "id": "blk-home-split",
        "type": "image-text",
        "name": "Admissions Spotlight Split",
        "hidden": false,
        "visibility": {
          "desktop": true,
          "tablet": true,
          "mobile": true
        },
        "content": {
          "eyebrow": "ADMISSIONS 2026–27",
          "heading": "A Safe, Nurturing Campus for Young Minds",
          "body": "We welcome children from across Purnea and Mirganj to grow in academic excellence, spiritual formation, and character confidence.",
          "ctaLabel": "Apply Online Now",
          "ctaHref": "/admissions.html",
          "imageUrl": "/assets/cms-admission-students.png",
          "imagePosition": "right"
        },
        "style": {
          "fontFamily": "Inter",
          "fontSize": "16px",
          "fontWeight": "400",
          "textColor": "#1E293B",
          "backgroundColor": "#F8FAFC",
          "paddingY": 40,
          "paddingX": 36,
          "marginY": 16,
          "borderRadius": 16,
          "shadow": "sm",
          "alignment": "left"
        }
      },
      {
        "id": "blk-home-news",
        "type": "news-feed",
        "name": "Latest News & Notices",
        "hidden": false,
        "visibility": {
          "desktop": true,
          "tablet": true,
          "mobile": true
        },
        "content": {
          "heading": "Latest School Announcements",
          "subheading": "Stay informed about admissions, holidays, and campus celebrations.",
          "maxItems": 3
        },
        "style": {
          "fontFamily": "Inter",
          "fontSize": "15px",
          "fontWeight": "500",
          "textColor": "#1E3A5F",
          "backgroundColor": "#FFFFFF",
          "paddingY": 36,
          "paddingX": 32,
          "marginY": 16,
          "borderRadius": 16,
          "shadow": "sm",
          "alignment": "left"
        }
      },
      {
        "id": "blk-home-cta",
        "type": "cta",
        "name": "Support & Admissions Banner",
        "hidden": false,
        "visibility": {
          "desktop": true,
          "tablet": true,
          "mobile": true
        },
        "content": {
          "heading": "Partner With Us to Transform Lives in Bihar",
          "subheading": "Schedule a campus visit or begin your child’s admission application today.",
          "ctaLabel": "Enroll Your Child",
          "ctaHref": "/admissions.html"
        },
        "style": {
          "fontFamily": "Cormorant Garamond",
          "fontSize": "32px",
          "fontWeight": "700",
          "textColor": "#FFFFFF",
          "backgroundColor": "#1E3A5F",
          "backgroundGradient": "linear-gradient(120deg, #1E3A5F 0%, #2B4F7E 100%)",
          "paddingY": 44,
          "paddingX": 36,
          "marginY": 16,
          "borderRadius": 16,
          "shadow": "md",
          "alignment": "center"
        }
      }
    ]
  },
  "about-us": {
    "slug": "about-us",
    "title": "About Us",
    "route": "/about-us.html",
    "lastSavedAt": "2026-12-16T12:00:00.000Z",
    "lastPublishedAt": "2026-12-16T12:00:00.000Z",
    "status": "Published",
    "blocks": [
      {
        "id": "blk-about-principal",
        "type": "principal",
        "name": "Principal's Message",
        "hidden": false,
        "visibility": {
          "desktop": true,
          "tablet": true,
          "mobile": true
        },
        "content": {
          "eyebrow": "MESSAGE FROM THE PRINCIPAL",
          "heading": "Educating the Heart and Mind Together",
          "body": "At Christ Mission School, every child is known by name, nurtured with compassion, and challenged to pursue excellence in scholarship and service.",
          "authorName": "Rev. Thomas Mathew",
          "authorRole": "Principal, Christ Mission School Purnea",
          "imageUrl": "/assets/about-us-principal.png"
        },
        "style": {
          "fontFamily": "Inter",
          "fontSize": "16px",
          "fontWeight": "400",
          "textColor": "#1E293B",
          "backgroundColor": "#FFFFFF",
          "paddingY": 40,
          "paddingX": 36,
          "marginY": 0,
          "borderRadius": 16,
          "shadow": "sm",
          "alignment": "left"
        }
      },
      {
        "id": "blk-about-section",
        "type": "about",
        "name": "Our Heritage & Calling",
        "hidden": false,
        "visibility": {
          "desktop": true,
          "tablet": true,
          "mobile": true
        },
        "content": {
          "eyebrow": "ESTABLISHED IN MIRGANJ, PURNEA",
          "heading": "Serving Communities Across North Bihar",
          "body": "Founded with a mission to bring high-quality English-medium education to rural and semi-urban families, Christ Mission School blends rigorous academics with timeless moral values.",
          "highlights": [
            "Faith-anchored character formation",
            "English medium curriculum",
            "Community scholarship programs"
          ]
        },
        "style": {
          "fontFamily": "Inter",
          "fontSize": "16px",
          "fontWeight": "400",
          "textColor": "#1E293B",
          "backgroundColor": "#F8FAFC",
          "paddingY": 36,
          "paddingX": 36,
          "marginY": 16,
          "borderRadius": 16,
          "shadow": "none",
          "alignment": "left"
        }
      }
    ]
  },
  "academics": {
    "slug": "academics",
    "title": "Academics",
    "route": "/academics.html",
    "lastSavedAt": "2026-12-16T12:00:00.000Z",
    "lastPublishedAt": "2026-12-16T12:00:00.000Z",
    "status": "Published",
    "blocks": [
      {
        "id": "blk-acad-split",
        "type": "image-text",
        "name": "Modern Curriculum Overview",
        "hidden": false,
        "visibility": {
          "desktop": true,
          "tablet": true,
          "mobile": true
        },
        "content": {
          "eyebrow": "ACADEMIC EXCELLENCE",
          "heading": "Foundational Literacy, STEM & Values",
          "body": "Structured learning pathways from Early Childhood (Nursery–UKG) through Primary (Classes 1–5) and Middle School (Classes 6–8).",
          "ctaLabel": "View Admissions Process",
          "ctaHref": "/admissions.html",
          "imageUrl": "/assets/academics-modern.png",
          "imagePosition": "left"
        },
        "style": {
          "fontFamily": "Inter",
          "fontSize": "16px",
          "fontWeight": "400",
          "textColor": "#1E293B",
          "backgroundColor": "#FFFFFF",
          "paddingY": 40,
          "paddingX": 36,
          "marginY": 0,
          "borderRadius": 16,
          "shadow": "sm",
          "alignment": "left"
        }
      },
      {
        "id": "blk-acad-faculty",
        "type": "faculty",
        "name": "Faculty Leadership Cards",
        "hidden": false,
        "visibility": {
          "desktop": true,
          "tablet": true,
          "mobile": true
        },
        "content": {
          "heading": "Meet Our Dedicated Faculty",
          "members": [
            {
              "name": "Mrs. Rebecca Joseph",
              "role": "Head of Kindergarten Wing",
              "qualification": "M.A, Montessori Dip.",
              "imageUrl": "/assets/careers-join-mentoring.png"
            },
            {
              "name": "Mr. David Kerketta",
              "role": "Senior Mathematics & Science",
              "qualification": "M.Sc, B.Ed",
              "imageUrl": "/assets/about-us-principal.png"
            },
            {
              "name": "Ms. Priya Kumari",
              "role": "English & Literary Arts",
              "qualification": "M.A English, B.Ed",
              "imageUrl": "/assets/cms-admission-classroom.png"
            }
          ]
        },
        "style": {
          "fontFamily": "Inter",
          "fontSize": "15px",
          "fontWeight": "500",
          "textColor": "#1E3A5F",
          "backgroundColor": "#F8FAFC",
          "paddingY": 36,
          "paddingX": 32,
          "marginY": 16,
          "borderRadius": 16,
          "shadow": "sm",
          "alignment": "center"
        }
      }
    ]
  },
  "admissions": {
    "slug": "admissions",
    "title": "Admissions",
    "route": "/admissions.html",
    "lastSavedAt": "2026-12-16T12:00:00.000Z",
    "lastPublishedAt": "2026-12-16T12:00:00.000Z",
    "status": "Published",
    "blocks": [
      {
        "id": "blk-adm-cta",
        "type": "cta",
        "name": "Admissions 2026–27 Banner",
        "hidden": false,
        "visibility": {
          "desktop": true,
          "tablet": true,
          "mobile": true
        },
        "content": {
          "heading": "Admissions Open — Nursery to Class 8",
          "subheading": "Simple 3-step admission process: Online Application, Document Verification, and Family Interaction.",
          "ctaLabel": "Start Application Form",
          "ctaHref": "/admissions.html#admissionForm"
        },
        "style": {
          "fontFamily": "Cormorant Garamond",
          "fontSize": "34px",
          "fontWeight": "700",
          "textColor": "#FFFFFF",
          "backgroundColor": "#1E3A5F",
          "paddingY": 44,
          "paddingX": 36,
          "marginY": 0,
          "borderRadius": 16,
          "shadow": "md",
          "alignment": "center"
        }
      },
      {
        "id": "blk-adm-testimonials",
        "type": "testimonials",
        "name": "Parent Testimonials",
        "hidden": false,
        "visibility": {
          "desktop": true,
          "tablet": true,
          "mobile": true
        },
        "content": {
          "heading": "What Purnea Parents Say",
          "items": [
            {
              "quote": "The discipline, kindness of teachers, and English fluency my daughter gained at CMS has amazed our whole family.",
              "author": "Rajesh Sharma",
              "role": "Parent of Class 5 Student"
            },
            {
              "quote": "Truly affordable quality education with genuine care for moral character.",
              "author": "Martha Tigga",
              "role": "Parent of Nursery Student"
            }
          ]
        },
        "style": {
          "fontFamily": "Inter",
          "fontSize": "15px",
          "fontWeight": "400",
          "textColor": "#1E293B",
          "backgroundColor": "#FFFFFF",
          "paddingY": 36,
          "paddingX": 32,
          "marginY": 16,
          "borderRadius": 16,
          "shadow": "sm",
          "alignment": "left"
        }
      }
    ]
  },
  "gallery": {
    "slug": "gallery",
    "title": "Gallery",
    "route": "/life-at-cms.html",
    "lastSavedAt": "2026-12-16T12:00:00.000Z",
    "lastPublishedAt": "2026-12-16T12:00:00.000Z",
    "status": "Published",
    "blocks": [
      {
        "id": "blk-gal-grid",
        "type": "gallery",
        "name": "Campus Life Photo Grid",
        "hidden": false,
        "visibility": {
          "desktop": true,
          "tablet": true,
          "mobile": true
        },
        "content": {
          "heading": "Campus Life & Celebrations",
          "subheading": "Moments from classrooms, sports fields, and community fellowship.",
          "columns": 3,
          "images": [
            {
              "url": "/assets/campus-real-hero.jpg",
              "caption": "Main School Campus"
            },
            {
              "url": "/assets/life-at-cms-sports.png",
              "caption": "Annual Sports Day"
            },
            {
              "url": "/assets/life-at-cms-activities.png",
              "caption": "Cultural Activities"
            },
            {
              "url": "/assets/cms-admission-classroom.png",
              "caption": "Classroom Learning"
            },
            {
              "url": "/assets/our-mission-community.png",
              "caption": "Community Outreach"
            },
            {
              "url": "/assets/cms-students-hero.png",
              "caption": "CMS Students"
            }
          ]
        },
        "style": {
          "fontFamily": "Inter",
          "fontSize": "15px",
          "fontWeight": "500",
          "textColor": "#1E3A5F",
          "backgroundColor": "#FFFFFF",
          "paddingY": 36,
          "paddingX": 32,
          "marginY": 0,
          "borderRadius": 16,
          "shadow": "sm",
          "alignment": "left"
        }
      }
    ]
  },
  "contact": {
    "slug": "contact",
    "title": "Contact",
    "route": "/index.html#contact",
    "lastSavedAt": "2026-12-16T12:00:00.000Z",
    "lastPublishedAt": "2026-12-16T12:00:00.000Z",
    "status": "Published",
    "blocks": [
      {
        "id": "blk-contact-main",
        "type": "contact",
        "name": "Campus Location & Inquiry Form",
        "hidden": false,
        "visibility": {
          "desktop": true,
          "tablet": true,
          "mobile": true
        },
        "content": {
          "heading": "Visit India Mission Campus",
          "address": "India Mission Campus, Mirganj, Purnea, Bihar – 854304",
          "phone": "+91 77829 54214 · +91 87893 82907",
          "email": "cmsmirganj@gmail.com",
          "hours": "Monday – Saturday · 8:00 AM – 2:30 PM",
          "showForm": true
        },
        "style": {
          "fontFamily": "Inter",
          "fontSize": "15px",
          "fontWeight": "400",
          "textColor": "#1E293B",
          "backgroundColor": "#FFFFFF",
          "paddingY": 36,
          "paddingX": 36,
          "marginY": 0,
          "borderRadius": 16,
          "shadow": "sm",
          "alignment": "left"
        }
      }
    ]
  }
} as unknown as Record<PageSlug, PageDocument>;

export const SEED_ADMISSION_FORM_CONFIG = {
  "activeSessionId": "sess-2026-27",
  "sessions": [
    {
      "id": "sess-2026-27",
      "academicYear": "2026–2027",
      "applicationIdPrefix": "CMS-2026-",
      "nextSequenceNumber": 1011,
      "version": 1,
      "schemaStatus": "Published",
      "lastSavedAt": "2026-12-16T12:00:00.000Z",
      "lastPublishedAt": "2026-12-16T12:00:00.000Z",
      "window": {
        "status": "open",
        "startDate": "2025-11-01",
        "closingDate": "2027-04-30",
        "closedBannerMessage": "Admissions for this academic session are currently closed. Please contact the Mirganj Campus Admissions Office (+91 77829 54214) for waitlist inquiries."
      },
      "header": {
        "title": "ADMISSION FORM",
        "subtitle": "Academic Session 2026–2027",
        "mediumBadge": "Medium of Instruction: English Medium Only",
        "ageEligibilityNotice": "Minimum age for Nursery admission is 3+ years as of 31 March 2026. Please verify Date of Birth against the Birth Certificate.",
        "instructions": "Please complete all mandatory fields accurately in BLOCK LETTERS and upload clear scanned copies of required documents.",
        "declarationTerms": "I hereby declare that all information provided in this admission application is true and correct to the best of my knowledge. I agree to abide by the rules, academic discipline, and values of Christ Mission School, Purnea."
      },
      "grades": [
        {
          "id": "grd-nursery",
          "name": "Nursery",
          "enabled": true,
          "order": 0,
          "seatLimit": 40,
          "minDob": "2021-04-01",
          "maxDob": "2023-03-31",
          "fee": 150
        },
        {
          "id": "grd-lkg",
          "name": "LKG",
          "enabled": true,
          "order": 1,
          "seatLimit": 40,
          "minDob": "2020-04-01",
          "maxDob": "2022-03-31",
          "fee": 150
        },
        {
          "id": "grd-ukg",
          "name": "UKG",
          "enabled": true,
          "order": 2,
          "seatLimit": 40,
          "minDob": "2019-04-01",
          "maxDob": "2021-03-31",
          "fee": 150
        },
        {
          "id": "grd-1",
          "name": "Class 1",
          "enabled": true,
          "order": 3,
          "seatLimit": 45,
          "minDob": "2018-04-01",
          "maxDob": "2020-03-31",
          "fee": 150
        },
        {
          "id": "grd-2",
          "name": "Class 2",
          "enabled": true,
          "order": 4,
          "seatLimit": 45,
          "minDob": "2017-04-01",
          "maxDob": "2019-03-31",
          "fee": 150
        },
        {
          "id": "grd-3",
          "name": "Class 3",
          "enabled": true,
          "order": 5,
          "seatLimit": 45,
          "minDob": "2016-04-01",
          "maxDob": "2018-03-31",
          "fee": 150
        },
        {
          "id": "grd-4",
          "name": "Class 4",
          "enabled": true,
          "order": 6,
          "seatLimit": 45,
          "minDob": "2015-04-01",
          "maxDob": "2017-03-31",
          "fee": 150
        },
        {
          "id": "grd-5",
          "name": "Class 5",
          "enabled": true,
          "order": 7,
          "seatLimit": 45,
          "minDob": "2014-04-01",
          "maxDob": "2016-03-31",
          "fee": 150
        },
        {
          "id": "grd-6",
          "name": "Class 6",
          "enabled": true,
          "order": 8,
          "seatLimit": 40,
          "minDob": "2013-04-01",
          "maxDob": "2015-03-31",
          "fee": 200
        },
        {
          "id": "grd-7",
          "name": "Class 7",
          "enabled": true,
          "order": 9,
          "seatLimit": 40,
          "minDob": "2012-04-01",
          "maxDob": "2014-03-31",
          "fee": 200
        },
        {
          "id": "grd-8",
          "name": "Class 8",
          "enabled": true,
          "order": 10,
          "seatLimit": 40,
          "minDob": "2011-04-01",
          "maxDob": "2013-03-31",
          "fee": 200
        },
        {
          "id": "grd-9",
          "name": "Class 9",
          "enabled": false,
          "order": 11,
          "seatLimit": 35,
          "minDob": "",
          "maxDob": "",
          "fee": 250
        }
      ],
      "studentPhoto": {
        "status": "mandatory",
        "maxSizeMb": 2,
        "label": "Upload Passport-Size Photo",
        "helperText": "JPG/PNG/WEBP, Max 2MB · Clear front-facing student portrait",
        "enableCropZoom": true
      },
      "parentPhoto": {
        "status": "optional",
        "maxSizeMb": 2,
        "label": "Father's / Guardian's Photo",
        "helperText": "JPG/PNG/WEBP, Max 2MB · Passport-size portrait",
        "enableCropZoom": true
      },
      "motherPhoto": {
        "status": "optional",
        "maxSizeMb": 2,
        "label": "Mother's Photo",
        "helperText": "JPG/PNG/WEBP, Max 2MB · Passport-size portrait",
        "enableCropZoom": true
      },
      "sections": [
        {
          "id": "sec-student",
          "title": "Student Details",
          "description": "Applicant personal particulars matching official birth records.",
          "fields": [
            {
              "id": "fld-student-name",
              "key": "student_name",
              "type": "text",
              "label": "Full Name of Student",
              "placeholder": "Enter student full name in BLOCK LETTERS",
              "helperText": "Must match the municipal Birth Certificate.",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {
                "minLength": 2,
                "maxLength": 80
              }
            },
            {
              "id": "fld-dob",
              "key": "dob",
              "type": "date",
              "label": "Date of Birth",
              "placeholder": "",
              "helperText": "Checked automatically against grade age eligibility.",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {}
            },
            {
              "id": "fld-gender",
              "key": "gender",
              "type": "radio",
              "label": "Gender",
              "placeholder": "",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "half",
              "options": [
                "Male",
                "Female",
                "Other"
              ],
              "validation": {}
            },
            {
              "id": "fld-blood",
              "key": "blood_group",
              "type": "select",
              "label": "Blood Group",
              "placeholder": "Select blood group",
              "helperText": "",
              "required": false,
              "visible": true,
              "width": "half",
              "options": [
                "A+",
                "A-",
                "B+",
                "B-",
                "AB+",
                "AB-",
                "O+",
                "O-"
              ],
              "validation": {}
            },
            {
              "id": "fld-nationality",
              "key": "nationality",
              "type": "text",
              "label": "Nationality",
              "placeholder": "Indian",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {}
            },
            {
              "id": "fld-religion",
              "key": "religion",
              "type": "select",
              "label": "Religion",
              "placeholder": "Select religion",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "half",
              "options": [
                "Christianity",
                "Hinduism",
                "Islam",
                "Sikhism",
                "Buddhism",
                "Jainism",
                "Other"
              ],
              "validation": {}
            },
            {
              "id": "fld-aadhaar",
              "key": "aadhaar",
              "type": "text",
              "label": "Student Aadhaar Number",
              "placeholder": "1234 5678 9012",
              "helperText": "Optional for Nursery applicants if not yet issued.",
              "required": false,
              "visible": true,
              "width": "half",
              "validation": {
                "pattern": "^(\\d{4}\\s?\\d{4}\\s?\\d{4})?$",
                "patternMessage": "Enter a valid 12-digit Aadhaar number."
              }
            }
          ]
        },
        {
          "id": "sec-parent",
          "title": "Parent / Guardian Info",
          "description": "Primary contact and residential details for school communications.",
          "fields": [
            {
              "id": "fld-father-name",
              "key": "father_name",
              "type": "text",
              "label": "Father's / Guardian's Full Name",
              "placeholder": "Enter father's or guardian's name",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {
                "minLength": 2,
                "maxLength": 80
              }
            },
            {
              "id": "fld-father-occ",
              "key": "father_occupation",
              "type": "text",
              "label": "Father's Occupation",
              "placeholder": "e.g. Teacher, Business, Government Service",
              "helperText": "",
              "required": false,
              "visible": true,
              "width": "half",
              "validation": {}
            },
            {
              "id": "fld-mother-name",
              "key": "mother_name",
              "type": "text",
              "label": "Mother's Full Name",
              "placeholder": "Enter mother's full name",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {
                "minLength": 2,
                "maxLength": 80
              }
            },
            {
              "id": "fld-parent-phone",
              "key": "parent_phone",
              "type": "phone",
              "label": "Primary Mobile / WhatsApp Number",
              "placeholder": "10-digit mobile number",
              "helperText": "Used for interview scheduling and SMS/WhatsApp updates.",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {
                "pattern": "^(\\+91[\\s-]?)?[6-9]\\d{9}$",
                "patternMessage": "Enter a valid 10-digit Indian mobile number."
              }
            },
            {
              "id": "fld-parent-email",
              "key": "parent_email",
              "type": "email",
              "label": "Parent Email Address",
              "placeholder": "parent@example.com",
              "helperText": "Admission confirmation & receipt will be sent here.",
              "required": false,
              "visible": true,
              "width": "half",
              "validation": {}
            },
            {
              "id": "fld-pin",
              "key": "pin_code",
              "type": "text",
              "label": "PIN Code",
              "placeholder": "854304",
              "helperText": "6-digit Bihar / India postal code.",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {
                "pattern": "^\\d{6}$",
                "patternMessage": "PIN code must be exactly 6 digits."
              }
            },
            {
              "id": "fld-address",
              "key": "residential_address",
              "type": "textarea",
              "label": "Complete Residential Address",
              "placeholder": "House No., Street, Village/Town, District, Bihar",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "full",
              "validation": {
                "minLength": 8,
                "maxLength": 300
              }
            }
          ]
        },
        {
          "id": "sec-academic",
          "title": "Academic History",
          "description": "Previous schooling details (automatically hidden for Nursery applicants).",
          "fields": [
            {
              "id": "fld-prev-school",
              "key": "previous_school_name",
              "type": "text",
              "label": "Previous School Name",
              "placeholder": "Enter name of last attended school",
              "helperText": "Shown only for grades above Nursery.",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {},
              "condition": {
                "enabled": true,
                "dependsOnFieldKey": "class_applying",
                "operator": "not_equals",
                "value": "Nursery"
              }
            },
            {
              "id": "fld-prev-board",
              "key": "previous_board",
              "type": "select",
              "label": "Board / Affiliation",
              "placeholder": "Select board",
              "helperText": "",
              "required": false,
              "visible": true,
              "width": "half",
              "options": [
                "CBSE",
                "ICSE",
                "BSEB (Bihar Board)",
                "Other State Board",
                "Not Applicable"
              ],
              "validation": {},
              "condition": {
                "enabled": true,
                "dependsOnFieldKey": "class_applying",
                "operator": "not_equals",
                "value": "Nursery"
              }
            },
            {
              "id": "fld-tc-no",
              "key": "tc_number",
              "type": "text",
              "label": "Transfer Certificate (TC) Number",
              "placeholder": "Optional if awaiting issue",
              "helperText": "",
              "required": false,
              "visible": true,
              "width": "half",
              "validation": {},
              "condition": {
                "enabled": true,
                "dependsOnFieldKey": "class_applying",
                "operator": "not_equals",
                "value": "Nursery"
              }
            }
          ]
        },
        {
          "id": "sec-transport",
          "title": "Transport & Support Services",
          "description": "Optional school bus facility and student support requests.",
          "fields": [
            {
              "id": "fld-transport-req",
              "key": "transport_required",
              "type": "radio",
              "label": "School Transport Required?",
              "placeholder": "",
              "helperText": "Select Yes to choose a Mirganj / Purnea bus route.",
              "required": true,
              "visible": true,
              "width": "half",
              "options": [
                "No",
                "Yes"
              ],
              "validation": {}
            },
            {
              "id": "fld-bus-route",
              "key": "bus_route",
              "type": "select",
              "label": "Preferred Bus Route",
              "placeholder": "Select pickup corridor",
              "helperText": "Available routes operated by Christ Mission School.",
              "required": true,
              "visible": true,
              "width": "half",
              "options": [
                "Mirganj Chowk – Campus",
                "Line Bazar – Purnea Court",
                "Dhamdaha Road Corridor",
                "Banmankhi Link Route"
              ],
              "validation": {},
              "condition": {
                "enabled": true,
                "dependsOnFieldKey": "transport_required",
                "operator": "equals",
                "value": "Yes"
              }
            },
            {
              "id": "fld-special-notes",
              "key": "medical_or_notes",
              "type": "textarea",
              "label": "Medical Allergies or Special Requests",
              "placeholder": "Mention any allergies, sibling studying at CMS, or scholarship inquiry (optional)",
              "helperText": "",
              "required": false,
              "visible": true,
              "width": "full",
              "validation": {
                "maxLength": 400
              }
            }
          ]
        }
      ],
      "documents": [
        {
          "id": "doc-birth",
          "key": "doc_birth",
          "label": "Birth Certificate",
          "description": "Municipal or Hospital Birth Certificate copy",
          "status": "mandatory",
          "maxSizeMb": 5,
          "acceptedFormats": [
            "PDF",
            "JPG",
            "PNG"
          ]
        },
        {
          "id": "doc-photo",
          "key": "doc_photo",
          "label": "Student Passport Photograph",
          "description": "Recent colour passport-size photo against light background",
          "status": "mandatory",
          "maxSizeMb": 2,
          "acceptedFormats": [
            "JPG",
            "PNG"
          ]
        },
        {
          "id": "doc-aadhaar",
          "key": "doc_aadhaar",
          "label": "Aadhaar / Government ID Proof",
          "description": "Student or Parent Aadhaar card copy",
          "status": "mandatory",
          "maxSizeMb": 5,
          "acceptedFormats": [
            "PDF",
            "JPG",
            "PNG"
          ]
        },
        {
          "id": "doc-tc",
          "key": "doc_tc",
          "label": "Transfer Certificate (TC)",
          "description": "Required for admission into Class 2 and above",
          "status": "optional",
          "maxSizeMb": 5,
          "acceptedFormats": [
            "PDF",
            "JPG",
            "PNG"
          ]
        },
        {
          "id": "doc-marksheet",
          "key": "doc_marksheet",
          "label": "Previous Class Marksheet / Report Card",
          "description": "Latest annual progress report from previous school",
          "status": "optional",
          "maxSizeMb": 5,
          "acceptedFormats": [
            "PDF",
            "JPG",
            "PNG"
          ]
        }
      ],
      "submission": {
        "confirmationTitle": "Admission Application Received!",
        "confirmationMessage": "Thank you for applying to Christ Mission School, Purnea. Our Admissions Office has recorded your application and will contact you via phone/WhatsApp to confirm the document verification & family interaction slot.",
        "paymentEnabled": true,
        "defaultFeeAmount": 150,
        "paymentGateway": "all",
        "paymentMethods": {
          "razorpay": true,
          "upi": true,
          "qr": true,
          "manualOffline": true
        },
        "upiId": "cmsmirganj@sbi",
        "paymentInstructions": "A non-refundable application processing fee is payable via UPI, QR Code, Razorpay / Card, or Net Banking upon submitting this form."
      }
    },
    {
      "id": "sess-2027-28",
      "academicYear": "2027–2028",
      "applicationIdPrefix": "CMS-2027-",
      "nextSequenceNumber": 1,
      "version": 1,
      "schemaStatus": "Draft",
      "lastSavedAt": "2026-12-16T12:00:00.000Z",
      "window": {
        "status": "open",
        "startDate": "2026-11-01",
        "closingDate": "2028-04-30",
        "closedBannerMessage": "Admissions for this academic session are currently closed. Please contact the Mirganj Campus Admissions Office (+91 77829 54214) for waitlist inquiries."
      },
      "header": {
        "title": "ADMISSION FORM",
        "subtitle": "Academic Session 2027–2028",
        "mediumBadge": "Medium of Instruction: English Medium Only",
        "ageEligibilityNotice": "Minimum age for Nursery admission is 3+ years as of 31 March 2027. Please verify Date of Birth against the Birth Certificate.",
        "instructions": "Please complete all mandatory fields accurately in BLOCK LETTERS and upload clear scanned copies of required documents.",
        "declarationTerms": "I hereby declare that all information provided in this admission application is true and correct to the best of my knowledge. I agree to abide by the rules, academic discipline, and values of Christ Mission School, Purnea."
      },
      "grades": [
        {
          "id": "grd-nursery",
          "name": "Nursery",
          "enabled": true,
          "order": 0,
          "seatLimit": 40,
          "minDob": "2022-04-01",
          "maxDob": "2024-03-31",
          "fee": 150
        },
        {
          "id": "grd-lkg",
          "name": "LKG",
          "enabled": true,
          "order": 1,
          "seatLimit": 40,
          "minDob": "2021-04-01",
          "maxDob": "2023-03-31",
          "fee": 150
        },
        {
          "id": "grd-ukg",
          "name": "UKG",
          "enabled": true,
          "order": 2,
          "seatLimit": 40,
          "minDob": "2020-04-01",
          "maxDob": "2022-03-31",
          "fee": 150
        },
        {
          "id": "grd-1",
          "name": "Class 1",
          "enabled": true,
          "order": 3,
          "seatLimit": 45,
          "minDob": "2019-04-01",
          "maxDob": "2021-03-31",
          "fee": 150
        },
        {
          "id": "grd-2",
          "name": "Class 2",
          "enabled": true,
          "order": 4,
          "seatLimit": 45,
          "minDob": "2018-04-01",
          "maxDob": "2020-03-31",
          "fee": 150
        },
        {
          "id": "grd-3",
          "name": "Class 3",
          "enabled": true,
          "order": 5,
          "seatLimit": 45,
          "minDob": "2017-04-01",
          "maxDob": "2019-03-31",
          "fee": 150
        },
        {
          "id": "grd-4",
          "name": "Class 4",
          "enabled": true,
          "order": 6,
          "seatLimit": 45,
          "minDob": "2016-04-01",
          "maxDob": "2018-03-31",
          "fee": 150
        },
        {
          "id": "grd-5",
          "name": "Class 5",
          "enabled": true,
          "order": 7,
          "seatLimit": 45,
          "minDob": "2015-04-01",
          "maxDob": "2017-03-31",
          "fee": 150
        },
        {
          "id": "grd-6",
          "name": "Class 6",
          "enabled": true,
          "order": 8,
          "seatLimit": 40,
          "minDob": "2014-04-01",
          "maxDob": "2016-03-31",
          "fee": 200
        },
        {
          "id": "grd-7",
          "name": "Class 7",
          "enabled": true,
          "order": 9,
          "seatLimit": 40,
          "minDob": "2013-04-01",
          "maxDob": "2015-03-31",
          "fee": 200
        },
        {
          "id": "grd-8",
          "name": "Class 8",
          "enabled": true,
          "order": 10,
          "seatLimit": 40,
          "minDob": "2012-04-01",
          "maxDob": "2014-03-31",
          "fee": 200
        },
        {
          "id": "grd-9",
          "name": "Class 9",
          "enabled": false,
          "order": 11,
          "seatLimit": 35,
          "minDob": "",
          "maxDob": "",
          "fee": 250
        }
      ],
      "studentPhoto": {
        "status": "mandatory",
        "maxSizeMb": 2,
        "label": "Upload Passport-Size Photo",
        "helperText": "JPG/PNG/WEBP, Max 2MB · Clear front-facing student portrait",
        "enableCropZoom": true
      },
      "parentPhoto": {
        "status": "optional",
        "maxSizeMb": 2,
        "label": "Father's / Guardian's Photo",
        "helperText": "JPG/PNG/WEBP, Max 2MB · Passport-size portrait",
        "enableCropZoom": true
      },
      "motherPhoto": {
        "status": "optional",
        "maxSizeMb": 2,
        "label": "Mother's Photo",
        "helperText": "JPG/PNG/WEBP, Max 2MB · Passport-size portrait",
        "enableCropZoom": true
      },
      "sections": [
        {
          "id": "sec-student",
          "title": "Student Details",
          "description": "Applicant personal particulars matching official birth records.",
          "fields": [
            {
              "id": "fld-student-name",
              "key": "student_name",
              "type": "text",
              "label": "Full Name of Student",
              "placeholder": "Enter student full name in BLOCK LETTERS",
              "helperText": "Must match the municipal Birth Certificate.",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {
                "minLength": 2,
                "maxLength": 80
              }
            },
            {
              "id": "fld-dob",
              "key": "dob",
              "type": "date",
              "label": "Date of Birth",
              "placeholder": "",
              "helperText": "Checked automatically against grade age eligibility.",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {}
            },
            {
              "id": "fld-gender",
              "key": "gender",
              "type": "radio",
              "label": "Gender",
              "placeholder": "",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "half",
              "options": [
                "Male",
                "Female",
                "Other"
              ],
              "validation": {}
            },
            {
              "id": "fld-blood",
              "key": "blood_group",
              "type": "select",
              "label": "Blood Group",
              "placeholder": "Select blood group",
              "helperText": "",
              "required": false,
              "visible": true,
              "width": "half",
              "options": [
                "A+",
                "A-",
                "B+",
                "B-",
                "AB+",
                "AB-",
                "O+",
                "O-"
              ],
              "validation": {}
            },
            {
              "id": "fld-nationality",
              "key": "nationality",
              "type": "text",
              "label": "Nationality",
              "placeholder": "Indian",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {}
            },
            {
              "id": "fld-religion",
              "key": "religion",
              "type": "select",
              "label": "Religion",
              "placeholder": "Select religion",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "half",
              "options": [
                "Christianity",
                "Hinduism",
                "Islam",
                "Sikhism",
                "Buddhism",
                "Jainism",
                "Other"
              ],
              "validation": {}
            },
            {
              "id": "fld-aadhaar",
              "key": "aadhaar",
              "type": "text",
              "label": "Student Aadhaar Number",
              "placeholder": "1234 5678 9012",
              "helperText": "Optional for Nursery applicants if not yet issued.",
              "required": false,
              "visible": true,
              "width": "half",
              "validation": {
                "pattern": "^(\\d{4}\\s?\\d{4}\\s?\\d{4})?$",
                "patternMessage": "Enter a valid 12-digit Aadhaar number."
              }
            }
          ]
        },
        {
          "id": "sec-parent",
          "title": "Parent / Guardian Info",
          "description": "Primary contact and residential details for school communications.",
          "fields": [
            {
              "id": "fld-father-name",
              "key": "father_name",
              "type": "text",
              "label": "Father's / Guardian's Full Name",
              "placeholder": "Enter father's or guardian's name",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {
                "minLength": 2,
                "maxLength": 80
              }
            },
            {
              "id": "fld-father-occ",
              "key": "father_occupation",
              "type": "text",
              "label": "Father's Occupation",
              "placeholder": "e.g. Teacher, Business, Government Service",
              "helperText": "",
              "required": false,
              "visible": true,
              "width": "half",
              "validation": {}
            },
            {
              "id": "fld-mother-name",
              "key": "mother_name",
              "type": "text",
              "label": "Mother's Full Name",
              "placeholder": "Enter mother's full name",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {
                "minLength": 2,
                "maxLength": 80
              }
            },
            {
              "id": "fld-parent-phone",
              "key": "parent_phone",
              "type": "phone",
              "label": "Primary Mobile / WhatsApp Number",
              "placeholder": "10-digit mobile number",
              "helperText": "Used for interview scheduling and SMS/WhatsApp updates.",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {
                "pattern": "^(\\+91[\\s-]?)?[6-9]\\d{9}$",
                "patternMessage": "Enter a valid 10-digit Indian mobile number."
              }
            },
            {
              "id": "fld-parent-email",
              "key": "parent_email",
              "type": "email",
              "label": "Parent Email Address",
              "placeholder": "parent@example.com",
              "helperText": "Admission confirmation & receipt will be sent here.",
              "required": false,
              "visible": true,
              "width": "half",
              "validation": {}
            },
            {
              "id": "fld-pin",
              "key": "pin_code",
              "type": "text",
              "label": "PIN Code",
              "placeholder": "854304",
              "helperText": "6-digit Bihar / India postal code.",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {
                "pattern": "^\\d{6}$",
                "patternMessage": "PIN code must be exactly 6 digits."
              }
            },
            {
              "id": "fld-address",
              "key": "residential_address",
              "type": "textarea",
              "label": "Complete Residential Address",
              "placeholder": "House No., Street, Village/Town, District, Bihar",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "full",
              "validation": {
                "minLength": 8,
                "maxLength": 300
              }
            }
          ]
        },
        {
          "id": "sec-academic",
          "title": "Academic History",
          "description": "Previous schooling details (automatically hidden for Nursery applicants).",
          "fields": [
            {
              "id": "fld-prev-school",
              "key": "previous_school_name",
              "type": "text",
              "label": "Previous School Name",
              "placeholder": "Enter name of last attended school",
              "helperText": "Shown only for grades above Nursery.",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {},
              "condition": {
                "enabled": true,
                "dependsOnFieldKey": "class_applying",
                "operator": "not_equals",
                "value": "Nursery"
              }
            },
            {
              "id": "fld-prev-board",
              "key": "previous_board",
              "type": "select",
              "label": "Board / Affiliation",
              "placeholder": "Select board",
              "helperText": "",
              "required": false,
              "visible": true,
              "width": "half",
              "options": [
                "CBSE",
                "ICSE",
                "BSEB (Bihar Board)",
                "Other State Board",
                "Not Applicable"
              ],
              "validation": {},
              "condition": {
                "enabled": true,
                "dependsOnFieldKey": "class_applying",
                "operator": "not_equals",
                "value": "Nursery"
              }
            },
            {
              "id": "fld-tc-no",
              "key": "tc_number",
              "type": "text",
              "label": "Transfer Certificate (TC) Number",
              "placeholder": "Optional if awaiting issue",
              "helperText": "",
              "required": false,
              "visible": true,
              "width": "half",
              "validation": {},
              "condition": {
                "enabled": true,
                "dependsOnFieldKey": "class_applying",
                "operator": "not_equals",
                "value": "Nursery"
              }
            }
          ]
        },
        {
          "id": "sec-transport",
          "title": "Transport & Support Services",
          "description": "Optional school bus facility and student support requests.",
          "fields": [
            {
              "id": "fld-transport-req",
              "key": "transport_required",
              "type": "radio",
              "label": "School Transport Required?",
              "placeholder": "",
              "helperText": "Select Yes to choose a Mirganj / Purnea bus route.",
              "required": true,
              "visible": true,
              "width": "half",
              "options": [
                "No",
                "Yes"
              ],
              "validation": {}
            },
            {
              "id": "fld-bus-route",
              "key": "bus_route",
              "type": "select",
              "label": "Preferred Bus Route",
              "placeholder": "Select pickup corridor",
              "helperText": "Available routes operated by Christ Mission School.",
              "required": true,
              "visible": true,
              "width": "half",
              "options": [
                "Mirganj Chowk – Campus",
                "Line Bazar – Purnea Court",
                "Dhamdaha Road Corridor",
                "Banmankhi Link Route"
              ],
              "validation": {},
              "condition": {
                "enabled": true,
                "dependsOnFieldKey": "transport_required",
                "operator": "equals",
                "value": "Yes"
              }
            },
            {
              "id": "fld-special-notes",
              "key": "medical_or_notes",
              "type": "textarea",
              "label": "Medical Allergies or Special Requests",
              "placeholder": "Mention any allergies, sibling studying at CMS, or scholarship inquiry (optional)",
              "helperText": "",
              "required": false,
              "visible": true,
              "width": "full",
              "validation": {
                "maxLength": 400
              }
            }
          ]
        }
      ],
      "documents": [
        {
          "id": "doc-birth",
          "key": "doc_birth",
          "label": "Birth Certificate",
          "description": "Municipal or Hospital Birth Certificate copy",
          "status": "mandatory",
          "maxSizeMb": 5,
          "acceptedFormats": [
            "PDF",
            "JPG",
            "PNG"
          ]
        },
        {
          "id": "doc-photo",
          "key": "doc_photo",
          "label": "Student Passport Photograph",
          "description": "Recent colour passport-size photo against light background",
          "status": "mandatory",
          "maxSizeMb": 2,
          "acceptedFormats": [
            "JPG",
            "PNG"
          ]
        },
        {
          "id": "doc-aadhaar",
          "key": "doc_aadhaar",
          "label": "Aadhaar / Government ID Proof",
          "description": "Student or Parent Aadhaar card copy",
          "status": "mandatory",
          "maxSizeMb": 5,
          "acceptedFormats": [
            "PDF",
            "JPG",
            "PNG"
          ]
        },
        {
          "id": "doc-tc",
          "key": "doc_tc",
          "label": "Transfer Certificate (TC)",
          "description": "Required for admission into Class 2 and above",
          "status": "optional",
          "maxSizeMb": 5,
          "acceptedFormats": [
            "PDF",
            "JPG",
            "PNG"
          ]
        },
        {
          "id": "doc-marksheet",
          "key": "doc_marksheet",
          "label": "Previous Class Marksheet / Report Card",
          "description": "Latest annual progress report from previous school",
          "status": "optional",
          "maxSizeMb": 5,
          "acceptedFormats": [
            "PDF",
            "JPG",
            "PNG"
          ]
        }
      ],
      "submission": {
        "confirmationTitle": "Admission Application Received!",
        "confirmationMessage": "Thank you for applying to Christ Mission School, Purnea. Our Admissions Office has recorded your application and will contact you via phone/WhatsApp to confirm the document verification & family interaction slot.",
        "paymentEnabled": true,
        "defaultFeeAmount": 150,
        "paymentGateway": "all",
        "paymentMethods": {
          "razorpay": true,
          "upi": true,
          "qr": true,
          "manualOffline": true
        },
        "upiId": "cmsmirganj@sbi",
        "paymentInstructions": "A non-refundable application processing fee is payable via UPI, QR Code, Razorpay / Card, or Net Banking upon submitting this form."
      }
    }
  ],
  "publishedSessions": {
    "sess-2026-27": {
      "id": "sess-2026-27",
      "academicYear": "2026–2027",
      "applicationIdPrefix": "CMS-2026-",
      "nextSequenceNumber": 1011,
      "version": 1,
      "schemaStatus": "Published",
      "lastSavedAt": "2026-12-16T12:00:00.000Z",
      "lastPublishedAt": "2026-12-16T12:00:00.000Z",
      "window": {
        "status": "open",
        "startDate": "2025-11-01",
        "closingDate": "2027-04-30",
        "closedBannerMessage": "Admissions for this academic session are currently closed. Please contact the Mirganj Campus Admissions Office (+91 77829 54214) for waitlist inquiries."
      },
      "header": {
        "title": "ADMISSION FORM",
        "subtitle": "Academic Session 2026–2027",
        "mediumBadge": "Medium of Instruction: English Medium Only",
        "ageEligibilityNotice": "Minimum age for Nursery admission is 3+ years as of 31 March 2026. Please verify Date of Birth against the Birth Certificate.",
        "instructions": "Please complete all mandatory fields accurately in BLOCK LETTERS and upload clear scanned copies of required documents.",
        "declarationTerms": "I hereby declare that all information provided in this admission application is true and correct to the best of my knowledge. I agree to abide by the rules, academic discipline, and values of Christ Mission School, Purnea."
      },
      "grades": [
        {
          "id": "grd-nursery",
          "name": "Nursery",
          "enabled": true,
          "order": 0,
          "seatLimit": 40,
          "minDob": "2021-04-01",
          "maxDob": "2023-03-31",
          "fee": 150
        },
        {
          "id": "grd-lkg",
          "name": "LKG",
          "enabled": true,
          "order": 1,
          "seatLimit": 40,
          "minDob": "2020-04-01",
          "maxDob": "2022-03-31",
          "fee": 150
        },
        {
          "id": "grd-ukg",
          "name": "UKG",
          "enabled": true,
          "order": 2,
          "seatLimit": 40,
          "minDob": "2019-04-01",
          "maxDob": "2021-03-31",
          "fee": 150
        },
        {
          "id": "grd-1",
          "name": "Class 1",
          "enabled": true,
          "order": 3,
          "seatLimit": 45,
          "minDob": "2018-04-01",
          "maxDob": "2020-03-31",
          "fee": 150
        },
        {
          "id": "grd-2",
          "name": "Class 2",
          "enabled": true,
          "order": 4,
          "seatLimit": 45,
          "minDob": "2017-04-01",
          "maxDob": "2019-03-31",
          "fee": 150
        },
        {
          "id": "grd-3",
          "name": "Class 3",
          "enabled": true,
          "order": 5,
          "seatLimit": 45,
          "minDob": "2016-04-01",
          "maxDob": "2018-03-31",
          "fee": 150
        },
        {
          "id": "grd-4",
          "name": "Class 4",
          "enabled": true,
          "order": 6,
          "seatLimit": 45,
          "minDob": "2015-04-01",
          "maxDob": "2017-03-31",
          "fee": 150
        },
        {
          "id": "grd-5",
          "name": "Class 5",
          "enabled": true,
          "order": 7,
          "seatLimit": 45,
          "minDob": "2014-04-01",
          "maxDob": "2016-03-31",
          "fee": 150
        },
        {
          "id": "grd-6",
          "name": "Class 6",
          "enabled": true,
          "order": 8,
          "seatLimit": 40,
          "minDob": "2013-04-01",
          "maxDob": "2015-03-31",
          "fee": 200
        },
        {
          "id": "grd-7",
          "name": "Class 7",
          "enabled": true,
          "order": 9,
          "seatLimit": 40,
          "minDob": "2012-04-01",
          "maxDob": "2014-03-31",
          "fee": 200
        },
        {
          "id": "grd-8",
          "name": "Class 8",
          "enabled": true,
          "order": 10,
          "seatLimit": 40,
          "minDob": "2011-04-01",
          "maxDob": "2013-03-31",
          "fee": 200
        },
        {
          "id": "grd-9",
          "name": "Class 9",
          "enabled": false,
          "order": 11,
          "seatLimit": 35,
          "minDob": "",
          "maxDob": "",
          "fee": 250
        }
      ],
      "studentPhoto": {
        "status": "mandatory",
        "maxSizeMb": 2,
        "label": "Upload Passport-Size Photo",
        "helperText": "JPG/PNG/WEBP, Max 2MB · Clear front-facing student portrait",
        "enableCropZoom": true
      },
      "parentPhoto": {
        "status": "optional",
        "maxSizeMb": 2,
        "label": "Father's / Guardian's Photo",
        "helperText": "JPG/PNG/WEBP, Max 2MB · Passport-size portrait",
        "enableCropZoom": true
      },
      "motherPhoto": {
        "status": "optional",
        "maxSizeMb": 2,
        "label": "Mother's Photo",
        "helperText": "JPG/PNG/WEBP, Max 2MB · Passport-size portrait",
        "enableCropZoom": true
      },
      "sections": [
        {
          "id": "sec-student",
          "title": "Student Details",
          "description": "Applicant personal particulars matching official birth records.",
          "fields": [
            {
              "id": "fld-student-name",
              "key": "student_name",
              "type": "text",
              "label": "Full Name of Student",
              "placeholder": "Enter student full name in BLOCK LETTERS",
              "helperText": "Must match the municipal Birth Certificate.",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {
                "minLength": 2,
                "maxLength": 80
              }
            },
            {
              "id": "fld-dob",
              "key": "dob",
              "type": "date",
              "label": "Date of Birth",
              "placeholder": "",
              "helperText": "Checked automatically against grade age eligibility.",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {}
            },
            {
              "id": "fld-gender",
              "key": "gender",
              "type": "radio",
              "label": "Gender",
              "placeholder": "",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "half",
              "options": [
                "Male",
                "Female",
                "Other"
              ],
              "validation": {}
            },
            {
              "id": "fld-blood",
              "key": "blood_group",
              "type": "select",
              "label": "Blood Group",
              "placeholder": "Select blood group",
              "helperText": "",
              "required": false,
              "visible": true,
              "width": "half",
              "options": [
                "A+",
                "A-",
                "B+",
                "B-",
                "AB+",
                "AB-",
                "O+",
                "O-"
              ],
              "validation": {}
            },
            {
              "id": "fld-nationality",
              "key": "nationality",
              "type": "text",
              "label": "Nationality",
              "placeholder": "Indian",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {}
            },
            {
              "id": "fld-religion",
              "key": "religion",
              "type": "select",
              "label": "Religion",
              "placeholder": "Select religion",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "half",
              "options": [
                "Christianity",
                "Hinduism",
                "Islam",
                "Sikhism",
                "Buddhism",
                "Jainism",
                "Other"
              ],
              "validation": {}
            },
            {
              "id": "fld-aadhaar",
              "key": "aadhaar",
              "type": "text",
              "label": "Student Aadhaar Number",
              "placeholder": "1234 5678 9012",
              "helperText": "Optional for Nursery applicants if not yet issued.",
              "required": false,
              "visible": true,
              "width": "half",
              "validation": {
                "pattern": "^(\\d{4}\\s?\\d{4}\\s?\\d{4})?$",
                "patternMessage": "Enter a valid 12-digit Aadhaar number."
              }
            }
          ]
        },
        {
          "id": "sec-parent",
          "title": "Parent / Guardian Info",
          "description": "Primary contact and residential details for school communications.",
          "fields": [
            {
              "id": "fld-father-name",
              "key": "father_name",
              "type": "text",
              "label": "Father's / Guardian's Full Name",
              "placeholder": "Enter father's or guardian's name",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {
                "minLength": 2,
                "maxLength": 80
              }
            },
            {
              "id": "fld-father-occ",
              "key": "father_occupation",
              "type": "text",
              "label": "Father's Occupation",
              "placeholder": "e.g. Teacher, Business, Government Service",
              "helperText": "",
              "required": false,
              "visible": true,
              "width": "half",
              "validation": {}
            },
            {
              "id": "fld-mother-name",
              "key": "mother_name",
              "type": "text",
              "label": "Mother's Full Name",
              "placeholder": "Enter mother's full name",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {
                "minLength": 2,
                "maxLength": 80
              }
            },
            {
              "id": "fld-parent-phone",
              "key": "parent_phone",
              "type": "phone",
              "label": "Primary Mobile / WhatsApp Number",
              "placeholder": "10-digit mobile number",
              "helperText": "Used for interview scheduling and SMS/WhatsApp updates.",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {
                "pattern": "^(\\+91[\\s-]?)?[6-9]\\d{9}$",
                "patternMessage": "Enter a valid 10-digit Indian mobile number."
              }
            },
            {
              "id": "fld-parent-email",
              "key": "parent_email",
              "type": "email",
              "label": "Parent Email Address",
              "placeholder": "parent@example.com",
              "helperText": "Admission confirmation & receipt will be sent here.",
              "required": false,
              "visible": true,
              "width": "half",
              "validation": {}
            },
            {
              "id": "fld-pin",
              "key": "pin_code",
              "type": "text",
              "label": "PIN Code",
              "placeholder": "854304",
              "helperText": "6-digit Bihar / India postal code.",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {
                "pattern": "^\\d{6}$",
                "patternMessage": "PIN code must be exactly 6 digits."
              }
            },
            {
              "id": "fld-address",
              "key": "residential_address",
              "type": "textarea",
              "label": "Complete Residential Address",
              "placeholder": "House No., Street, Village/Town, District, Bihar",
              "helperText": "",
              "required": true,
              "visible": true,
              "width": "full",
              "validation": {
                "minLength": 8,
                "maxLength": 300
              }
            }
          ]
        },
        {
          "id": "sec-academic",
          "title": "Academic History",
          "description": "Previous schooling details (automatically hidden for Nursery applicants).",
          "fields": [
            {
              "id": "fld-prev-school",
              "key": "previous_school_name",
              "type": "text",
              "label": "Previous School Name",
              "placeholder": "Enter name of last attended school",
              "helperText": "Shown only for grades above Nursery.",
              "required": true,
              "visible": true,
              "width": "half",
              "validation": {},
              "condition": {
                "enabled": true,
                "dependsOnFieldKey": "class_applying",
                "operator": "not_equals",
                "value": "Nursery"
              }
            },
            {
              "id": "fld-prev-board",
              "key": "previous_board",
              "type": "select",
              "label": "Board / Affiliation",
              "placeholder": "Select board",
              "helperText": "",
              "required": false,
              "visible": true,
              "width": "half",
              "options": [
                "CBSE",
                "ICSE",
                "BSEB (Bihar Board)",
                "Other State Board",
                "Not Applicable"
              ],
              "validation": {},
              "condition": {
                "enabled": true,
                "dependsOnFieldKey": "class_applying",
                "operator": "not_equals",
                "value": "Nursery"
              }
            },
            {
              "id": "fld-tc-no",
              "key": "tc_number",
              "type": "text",
              "label": "Transfer Certificate (TC) Number",
              "placeholder": "Optional if awaiting issue",
              "helperText": "",
              "required": false,
              "visible": true,
              "width": "half",
              "validation": {},
              "condition": {
                "enabled": true,
                "dependsOnFieldKey": "class_applying",
                "operator": "not_equals",
                "value": "Nursery"
              }
            }
          ]
        },
        {
          "id": "sec-transport",
          "title": "Transport & Support Services",
          "description": "Optional school bus facility and student support requests.",
          "fields": [
            {
              "id": "fld-transport-req",
              "key": "transport_required",
              "type": "radio",
              "label": "School Transport Required?",
              "placeholder": "",
              "helperText": "Select Yes to choose a Mirganj / Purnea bus route.",
              "required": true,
              "visible": true,
              "width": "half",
              "options": [
                "No",
                "Yes"
              ],
              "validation": {}
            },
            {
              "id": "fld-bus-route",
              "key": "bus_route",
              "type": "select",
              "label": "Preferred Bus Route",
              "placeholder": "Select pickup corridor",
              "helperText": "Available routes operated by Christ Mission School.",
              "required": true,
              "visible": true,
              "width": "half",
              "options": [
                "Mirganj Chowk – Campus",
                "Line Bazar – Purnea Court",
                "Dhamdaha Road Corridor",
                "Banmankhi Link Route"
              ],
              "validation": {},
              "condition": {
                "enabled": true,
                "dependsOnFieldKey": "transport_required",
                "operator": "equals",
                "value": "Yes"
              }
            },
            {
              "id": "fld-special-notes",
              "key": "medical_or_notes",
              "type": "textarea",
              "label": "Medical Allergies or Special Requests",
              "placeholder": "Mention any allergies, sibling studying at CMS, or scholarship inquiry (optional)",
              "helperText": "",
              "required": false,
              "visible": true,
              "width": "full",
              "validation": {
                "maxLength": 400
              }
            }
          ]
        }
      ],
      "documents": [
        {
          "id": "doc-birth",
          "key": "doc_birth",
          "label": "Birth Certificate",
          "description": "Municipal or Hospital Birth Certificate copy",
          "status": "mandatory",
          "maxSizeMb": 5,
          "acceptedFormats": [
            "PDF",
            "JPG",
            "PNG"
          ]
        },
        {
          "id": "doc-photo",
          "key": "doc_photo",
          "label": "Student Passport Photograph",
          "description": "Recent colour passport-size photo against light background",
          "status": "mandatory",
          "maxSizeMb": 2,
          "acceptedFormats": [
            "JPG",
            "PNG"
          ]
        },
        {
          "id": "doc-aadhaar",
          "key": "doc_aadhaar",
          "label": "Aadhaar / Government ID Proof",
          "description": "Student or Parent Aadhaar card copy",
          "status": "mandatory",
          "maxSizeMb": 5,
          "acceptedFormats": [
            "PDF",
            "JPG",
            "PNG"
          ]
        },
        {
          "id": "doc-tc",
          "key": "doc_tc",
          "label": "Transfer Certificate (TC)",
          "description": "Required for admission into Class 2 and above",
          "status": "optional",
          "maxSizeMb": 5,
          "acceptedFormats": [
            "PDF",
            "JPG",
            "PNG"
          ]
        },
        {
          "id": "doc-marksheet",
          "key": "doc_marksheet",
          "label": "Previous Class Marksheet / Report Card",
          "description": "Latest annual progress report from previous school",
          "status": "optional",
          "maxSizeMb": 5,
          "acceptedFormats": [
            "PDF",
            "JPG",
            "PNG"
          ]
        }
      ],
      "submission": {
        "confirmationTitle": "Admission Application Received!",
        "confirmationMessage": "Thank you for applying to Christ Mission School, Purnea. Our Admissions Office has recorded your application and will contact you via phone/WhatsApp to confirm the document verification & family interaction slot.",
        "paymentEnabled": true,
        "defaultFeeAmount": 150,
        "paymentGateway": "all",
        "paymentMethods": {
          "razorpay": true,
          "upi": true,
          "qr": true,
          "manualOffline": true
        },
        "upiId": "cmsmirganj@sbi",
        "paymentInstructions": "A non-refundable application processing fee is payable via UPI, QR Code, Razorpay / Card, or Net Banking upon submitting this form."
      }
    }
  },
  "versionHistory": [
    {
      "snapshotId": "sess-2026-27@v1",
      "sessionId": "sess-2026-27",
      "academicYear": "2026–2027",
      "version": 1,
      "publishedAt": "2026-12-16T12:00:00.000Z",
      "session": {
        "id": "sess-2026-27",
        "academicYear": "2026–2027",
        "applicationIdPrefix": "CMS-2026-",
        "nextSequenceNumber": 1011,
        "version": 1,
        "schemaStatus": "Published",
        "lastSavedAt": "2026-12-16T12:00:00.000Z",
        "lastPublishedAt": "2026-12-16T12:00:00.000Z",
        "window": {
          "status": "open",
          "startDate": "2025-11-01",
          "closingDate": "2027-04-30",
          "closedBannerMessage": "Admissions for this academic session are currently closed. Please contact the Mirganj Campus Admissions Office (+91 77829 54214) for waitlist inquiries."
        },
        "header": {
          "title": "ADMISSION FORM",
          "subtitle": "Academic Session 2026–2027",
          "mediumBadge": "Medium of Instruction: English Medium Only",
          "ageEligibilityNotice": "Minimum age for Nursery admission is 3+ years as of 31 March 2026. Please verify Date of Birth against the Birth Certificate.",
          "instructions": "Please complete all mandatory fields accurately in BLOCK LETTERS and upload clear scanned copies of required documents.",
          "declarationTerms": "I hereby declare that all information provided in this admission application is true and correct to the best of my knowledge. I agree to abide by the rules, academic discipline, and values of Christ Mission School, Purnea."
        },
        "grades": [
          {
            "id": "grd-nursery",
            "name": "Nursery",
            "enabled": true,
            "order": 0,
            "seatLimit": 40,
            "minDob": "2021-04-01",
            "maxDob": "2023-03-31",
            "fee": 150
          },
          {
            "id": "grd-lkg",
            "name": "LKG",
            "enabled": true,
            "order": 1,
            "seatLimit": 40,
            "minDob": "2020-04-01",
            "maxDob": "2022-03-31",
            "fee": 150
          },
          {
            "id": "grd-ukg",
            "name": "UKG",
            "enabled": true,
            "order": 2,
            "seatLimit": 40,
            "minDob": "2019-04-01",
            "maxDob": "2021-03-31",
            "fee": 150
          },
          {
            "id": "grd-1",
            "name": "Class 1",
            "enabled": true,
            "order": 3,
            "seatLimit": 45,
            "minDob": "2018-04-01",
            "maxDob": "2020-03-31",
            "fee": 150
          },
          {
            "id": "grd-2",
            "name": "Class 2",
            "enabled": true,
            "order": 4,
            "seatLimit": 45,
            "minDob": "2017-04-01",
            "maxDob": "2019-03-31",
            "fee": 150
          },
          {
            "id": "grd-3",
            "name": "Class 3",
            "enabled": true,
            "order": 5,
            "seatLimit": 45,
            "minDob": "2016-04-01",
            "maxDob": "2018-03-31",
            "fee": 150
          },
          {
            "id": "grd-4",
            "name": "Class 4",
            "enabled": true,
            "order": 6,
            "seatLimit": 45,
            "minDob": "2015-04-01",
            "maxDob": "2017-03-31",
            "fee": 150
          },
          {
            "id": "grd-5",
            "name": "Class 5",
            "enabled": true,
            "order": 7,
            "seatLimit": 45,
            "minDob": "2014-04-01",
            "maxDob": "2016-03-31",
            "fee": 150
          },
          {
            "id": "grd-6",
            "name": "Class 6",
            "enabled": true,
            "order": 8,
            "seatLimit": 40,
            "minDob": "2013-04-01",
            "maxDob": "2015-03-31",
            "fee": 200
          },
          {
            "id": "grd-7",
            "name": "Class 7",
            "enabled": true,
            "order": 9,
            "seatLimit": 40,
            "minDob": "2012-04-01",
            "maxDob": "2014-03-31",
            "fee": 200
          },
          {
            "id": "grd-8",
            "name": "Class 8",
            "enabled": true,
            "order": 10,
            "seatLimit": 40,
            "minDob": "2011-04-01",
            "maxDob": "2013-03-31",
            "fee": 200
          },
          {
            "id": "grd-9",
            "name": "Class 9",
            "enabled": false,
            "order": 11,
            "seatLimit": 35,
            "minDob": "",
            "maxDob": "",
            "fee": 250
          }
        ],
        "studentPhoto": {
          "status": "mandatory",
          "maxSizeMb": 2,
          "label": "Upload Passport-Size Photo",
          "helperText": "JPG/PNG/WEBP, Max 2MB · Clear front-facing student portrait",
          "enableCropZoom": true
        },
        "parentPhoto": {
          "status": "optional",
          "maxSizeMb": 2,
          "label": "Father's / Guardian's Photo",
          "helperText": "JPG/PNG/WEBP, Max 2MB · Passport-size portrait",
          "enableCropZoom": true
        },
        "motherPhoto": {
          "status": "optional",
          "maxSizeMb": 2,
          "label": "Mother's Photo",
          "helperText": "JPG/PNG/WEBP, Max 2MB · Passport-size portrait",
          "enableCropZoom": true
        },
        "sections": [
          {
            "id": "sec-student",
            "title": "Student Details",
            "description": "Applicant personal particulars matching official birth records.",
            "fields": [
              {
                "id": "fld-student-name",
                "key": "student_name",
                "type": "text",
                "label": "Full Name of Student",
                "placeholder": "Enter student full name in BLOCK LETTERS",
                "helperText": "Must match the municipal Birth Certificate.",
                "required": true,
                "visible": true,
                "width": "half",
                "validation": {
                  "minLength": 2,
                  "maxLength": 80
                }
              },
              {
                "id": "fld-dob",
                "key": "dob",
                "type": "date",
                "label": "Date of Birth",
                "placeholder": "",
                "helperText": "Checked automatically against grade age eligibility.",
                "required": true,
                "visible": true,
                "width": "half",
                "validation": {}
              },
              {
                "id": "fld-gender",
                "key": "gender",
                "type": "radio",
                "label": "Gender",
                "placeholder": "",
                "helperText": "",
                "required": true,
                "visible": true,
                "width": "half",
                "options": [
                  "Male",
                  "Female",
                  "Other"
                ],
                "validation": {}
              },
              {
                "id": "fld-blood",
                "key": "blood_group",
                "type": "select",
                "label": "Blood Group",
                "placeholder": "Select blood group",
                "helperText": "",
                "required": false,
                "visible": true,
                "width": "half",
                "options": [
                  "A+",
                  "A-",
                  "B+",
                  "B-",
                  "AB+",
                  "AB-",
                  "O+",
                  "O-"
                ],
                "validation": {}
              },
              {
                "id": "fld-nationality",
                "key": "nationality",
                "type": "text",
                "label": "Nationality",
                "placeholder": "Indian",
                "helperText": "",
                "required": true,
                "visible": true,
                "width": "half",
                "validation": {}
              },
              {
                "id": "fld-religion",
                "key": "religion",
                "type": "select",
                "label": "Religion",
                "placeholder": "Select religion",
                "helperText": "",
                "required": true,
                "visible": true,
                "width": "half",
                "options": [
                  "Christianity",
                  "Hinduism",
                  "Islam",
                  "Sikhism",
                  "Buddhism",
                  "Jainism",
                  "Other"
                ],
                "validation": {}
              },
              {
                "id": "fld-aadhaar",
                "key": "aadhaar",
                "type": "text",
                "label": "Student Aadhaar Number",
                "placeholder": "1234 5678 9012",
                "helperText": "Optional for Nursery applicants if not yet issued.",
                "required": false,
                "visible": true,
                "width": "half",
                "validation": {
                  "pattern": "^(\\d{4}\\s?\\d{4}\\s?\\d{4})?$",
                  "patternMessage": "Enter a valid 12-digit Aadhaar number."
                }
              }
            ]
          },
          {
            "id": "sec-parent",
            "title": "Parent / Guardian Info",
            "description": "Primary contact and residential details for school communications.",
            "fields": [
              {
                "id": "fld-father-name",
                "key": "father_name",
                "type": "text",
                "label": "Father's / Guardian's Full Name",
                "placeholder": "Enter father's or guardian's name",
                "helperText": "",
                "required": true,
                "visible": true,
                "width": "half",
                "validation": {
                  "minLength": 2,
                  "maxLength": 80
                }
              },
              {
                "id": "fld-father-occ",
                "key": "father_occupation",
                "type": "text",
                "label": "Father's Occupation",
                "placeholder": "e.g. Teacher, Business, Government Service",
                "helperText": "",
                "required": false,
                "visible": true,
                "width": "half",
                "validation": {}
              },
              {
                "id": "fld-mother-name",
                "key": "mother_name",
                "type": "text",
                "label": "Mother's Full Name",
                "placeholder": "Enter mother's full name",
                "helperText": "",
                "required": true,
                "visible": true,
                "width": "half",
                "validation": {
                  "minLength": 2,
                  "maxLength": 80
                }
              },
              {
                "id": "fld-parent-phone",
                "key": "parent_phone",
                "type": "phone",
                "label": "Primary Mobile / WhatsApp Number",
                "placeholder": "10-digit mobile number",
                "helperText": "Used for interview scheduling and SMS/WhatsApp updates.",
                "required": true,
                "visible": true,
                "width": "half",
                "validation": {
                  "pattern": "^(\\+91[\\s-]?)?[6-9]\\d{9}$",
                  "patternMessage": "Enter a valid 10-digit Indian mobile number."
                }
              },
              {
                "id": "fld-parent-email",
                "key": "parent_email",
                "type": "email",
                "label": "Parent Email Address",
                "placeholder": "parent@example.com",
                "helperText": "Admission confirmation & receipt will be sent here.",
                "required": false,
                "visible": true,
                "width": "half",
                "validation": {}
              },
              {
                "id": "fld-pin",
                "key": "pin_code",
                "type": "text",
                "label": "PIN Code",
                "placeholder": "854304",
                "helperText": "6-digit Bihar / India postal code.",
                "required": true,
                "visible": true,
                "width": "half",
                "validation": {
                  "pattern": "^\\d{6}$",
                  "patternMessage": "PIN code must be exactly 6 digits."
                }
              },
              {
                "id": "fld-address",
                "key": "residential_address",
                "type": "textarea",
                "label": "Complete Residential Address",
                "placeholder": "House No., Street, Village/Town, District, Bihar",
                "helperText": "",
                "required": true,
                "visible": true,
                "width": "full",
                "validation": {
                  "minLength": 8,
                  "maxLength": 300
                }
              }
            ]
          },
          {
            "id": "sec-academic",
            "title": "Academic History",
            "description": "Previous schooling details (automatically hidden for Nursery applicants).",
            "fields": [
              {
                "id": "fld-prev-school",
                "key": "previous_school_name",
                "type": "text",
                "label": "Previous School Name",
                "placeholder": "Enter name of last attended school",
                "helperText": "Shown only for grades above Nursery.",
                "required": true,
                "visible": true,
                "width": "half",
                "validation": {},
                "condition": {
                  "enabled": true,
                  "dependsOnFieldKey": "class_applying",
                  "operator": "not_equals",
                  "value": "Nursery"
                }
              },
              {
                "id": "fld-prev-board",
                "key": "previous_board",
                "type": "select",
                "label": "Board / Affiliation",
                "placeholder": "Select board",
                "helperText": "",
                "required": false,
                "visible": true,
                "width": "half",
                "options": [
                  "CBSE",
                  "ICSE",
                  "BSEB (Bihar Board)",
                  "Other State Board",
                  "Not Applicable"
                ],
                "validation": {},
                "condition": {
                  "enabled": true,
                  "dependsOnFieldKey": "class_applying",
                  "operator": "not_equals",
                  "value": "Nursery"
                }
              },
              {
                "id": "fld-tc-no",
                "key": "tc_number",
                "type": "text",
                "label": "Transfer Certificate (TC) Number",
                "placeholder": "Optional if awaiting issue",
                "helperText": "",
                "required": false,
                "visible": true,
                "width": "half",
                "validation": {},
                "condition": {
                  "enabled": true,
                  "dependsOnFieldKey": "class_applying",
                  "operator": "not_equals",
                  "value": "Nursery"
                }
              }
            ]
          },
          {
            "id": "sec-transport",
            "title": "Transport & Support Services",
            "description": "Optional school bus facility and student support requests.",
            "fields": [
              {
                "id": "fld-transport-req",
                "key": "transport_required",
                "type": "radio",
                "label": "School Transport Required?",
                "placeholder": "",
                "helperText": "Select Yes to choose a Mirganj / Purnea bus route.",
                "required": true,
                "visible": true,
                "width": "half",
                "options": [
                  "No",
                  "Yes"
                ],
                "validation": {}
              },
              {
                "id": "fld-bus-route",
                "key": "bus_route",
                "type": "select",
                "label": "Preferred Bus Route",
                "placeholder": "Select pickup corridor",
                "helperText": "Available routes operated by Christ Mission School.",
                "required": true,
                "visible": true,
                "width": "half",
                "options": [
                  "Mirganj Chowk – Campus",
                  "Line Bazar – Purnea Court",
                  "Dhamdaha Road Corridor",
                  "Banmankhi Link Route"
                ],
                "validation": {},
                "condition": {
                  "enabled": true,
                  "dependsOnFieldKey": "transport_required",
                  "operator": "equals",
                  "value": "Yes"
                }
              },
              {
                "id": "fld-special-notes",
                "key": "medical_or_notes",
                "type": "textarea",
                "label": "Medical Allergies or Special Requests",
                "placeholder": "Mention any allergies, sibling studying at CMS, or scholarship inquiry (optional)",
                "helperText": "",
                "required": false,
                "visible": true,
                "width": "full",
                "validation": {
                  "maxLength": 400
                }
              }
            ]
          }
        ],
        "documents": [
          {
            "id": "doc-birth",
            "key": "doc_birth",
            "label": "Birth Certificate",
            "description": "Municipal or Hospital Birth Certificate copy",
            "status": "mandatory",
            "maxSizeMb": 5,
            "acceptedFormats": [
              "PDF",
              "JPG",
              "PNG"
            ]
          },
          {
            "id": "doc-photo",
            "key": "doc_photo",
            "label": "Student Passport Photograph",
            "description": "Recent colour passport-size photo against light background",
            "status": "mandatory",
            "maxSizeMb": 2,
            "acceptedFormats": [
              "JPG",
              "PNG"
            ]
          },
          {
            "id": "doc-aadhaar",
            "key": "doc_aadhaar",
            "label": "Aadhaar / Government ID Proof",
            "description": "Student or Parent Aadhaar card copy",
            "status": "mandatory",
            "maxSizeMb": 5,
            "acceptedFormats": [
              "PDF",
              "JPG",
              "PNG"
            ]
          },
          {
            "id": "doc-tc",
            "key": "doc_tc",
            "label": "Transfer Certificate (TC)",
            "description": "Required for admission into Class 2 and above",
            "status": "optional",
            "maxSizeMb": 5,
            "acceptedFormats": [
              "PDF",
              "JPG",
              "PNG"
            ]
          },
          {
            "id": "doc-marksheet",
            "key": "doc_marksheet",
            "label": "Previous Class Marksheet / Report Card",
            "description": "Latest annual progress report from previous school",
            "status": "optional",
            "maxSizeMb": 5,
            "acceptedFormats": [
              "PDF",
              "JPG",
              "PNG"
            ]
          }
        ],
        "submission": {
          "confirmationTitle": "Admission Application Received!",
          "confirmationMessage": "Thank you for applying to Christ Mission School, Purnea. Our Admissions Office has recorded your application and will contact you via phone/WhatsApp to confirm the document verification & family interaction slot.",
          "paymentEnabled": true,
          "defaultFeeAmount": 150,
          "paymentGateway": "all",
          "paymentMethods": {
            "razorpay": true,
            "upi": true,
            "qr": true,
            "manualOffline": true
          },
          "upiId": "cmsmirganj@sbi",
          "paymentInstructions": "A non-refundable application processing fee is payable via UPI, QR Code, Razorpay / Card, or Net Banking upon submitting this form."
        }
      }
    }
  ]
} as unknown as AdmissionFormConfigStore;
