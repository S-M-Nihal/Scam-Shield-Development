import fs from 'node:fs';
import path from 'node:path';

const BANKS = ['SBI', 'HDFC', 'ICICI', 'Axis', 'PNB', 'Canara', 'Union Bank', 'Kotak'];
const APPS = ['PhonePe', 'GPay', 'Paytm', 'BHIM', 'YONO SBI', 'iMobile'];
const AMOUNTS = ['₹1,499', '₹4,999', '₹9,500', '₹24,999', '₹50,000', '₹1,25,000', 'Rs. 18,450'];
const PHONES = ['9876543210', '9123456789', '8899776655', '7012345678', '+91-9988776655'];
const BAD_URLS = [
  'http://sbi-kyc-update.xyz/login',
  'https://bit.ly/3xKycAlert',
  'http://192.168.14.92/verify-pan',
  'https://india-post-track.top/pay',
  'https://rbi-refund-claim.click/upi',
];
const APK_NAMES = [
  'Wedding_Invitation.apk',
  'RTO_eChallan_2026.apk',
  'PM_Kisan_Yojana.apk',
  'SBI_YONO_KYC.apk',
  'Electricity_Bill_Update.apk',
];
const BAD_UPIS = ['refund-care@upi', 'cbiverify@ybl', 'rbi-safe-dept@okaxis', 'cashback-desk@paytm'];
const TIMES = ['9:30 PM', '10:00 PM', '8:45 PM', '11:00 PM'];
const AGENCIES = ['CBI', 'Mumbai Cyber Police', 'ED', 'Narcotics Control Bureau', 'Customs Dept', 'TRAI'];
const COURIERS = ['FedEx', 'DHL', 'BlueDart', 'India Post'];

const SCAM_TEMPLATES = [
  // 1. electricity_threat
  {
    category: 'electricity_threat',
    lang: 'en',
    tpl: 'Dear Consumer, your electricity power will be disconnected tonight at {time} due to unpaid previous month bill. Immediately call electricity officer {phone} to avoid cut.',
  },
  {
    category: 'electricity_threat',
    lang: 'te',
    tpl: 'ప్రియమైన వినియోగదారుడా, గత నెల బిల్లు చెల్లించనందున ఈ రాత్రి {time} కి మీ విద్యుత్ కనెక్షన్ కట్ చేయబడుతుంది. వెంటనే ఆఫీసర్ {phone} కి కాల్ చేయండి.',
  },
  {
    category: 'electricity_threat',
    lang: 'hi',
    tpl: 'प्रिय उपभोक्ता, पिछले महीने का बिल बकाया होने के कारण आज रात {time} बजे आपकी बिजली काट दी जाएगी। तुरंत बिजली अधिकारी {phone} पर कॉल करें।',
  },
  {
    category: 'electricity_threat',
    lang: 'hinglish',
    tpl: 'Alert: Aapka bijli connection aaj raat {time} baje disconnect ho jayega bill update na hone ke karan. Turant officer {phone} par call karein.',
  },
  {
    category: 'electricity_threat',
    lang: 'tenglish',
    tpl: 'Meeku electricity bill pending undi, ee night {time} ki mee power cut avutundi. Ventane officer {phone} ki call cheyandi.',
  },

  // 2. fake_kyc
  {
    category: 'fake_kyc',
    lang: 'en',
    tpl: 'Dear {bank} Customer, your NetBanking & YONO account will be suspended today! Complete PAN KYC within 2 hours at {url} or call {phone}.',
  },
  {
    category: 'fake_kyc',
    lang: 'te',
    tpl: 'మీ {bank} ఖాతా ఈరోజు బ్లాక్ చేయబడుతుంది! 2 గంటల్లోగా మీ పాన్ KYC అప్‌డేట్ చేయడానికి {url} లింక్ క్లిక్ చేయండి.',
  },
  {
    category: 'fake_kyc',
    lang: 'hi',
    tpl: 'प्रिय {bank} ग्राहक, आपका खाता आज बंद हो जाएगा! 2 घंटे के अंदर अपना पैन KYC अपडेट करने के लिए {url} पर क्लिक करें।',
  },

  // 3. upi_collect_fraud
  {
    category: 'upi_collect_fraud',
    lang: 'en',
    tpl: 'Congratulations! You received {amt} cashback on {app}. Open collect request from {upi} and enter your UPI PIN to receive money into bank.',
  },
  {
    category: 'upi_collect_fraud',
    lang: 'te',
    tpl: 'అభినందనలు! మీకు {app} లో {amt} క్యాష్‌బ్యాక్ వచ్చింది. డబ్బులు పొందడానికి {upi} రిక్వెస్ట్ ఓపెన్ చేసి మీ UPI పిన్ ఎంటర్ చేయండి.',
  },
  {
    category: 'upi_collect_fraud',
    lang: 'hi',
    tpl: 'बधाई हो! आपको {app} पर {amt} कैशबैक मिला है। पैसे बैंक में पाने के लिए {upi} की रिक्वेस्ट स्वीकार कर अपना UPI पिन डालें।',
  },

  // 4. digital_arrest
  {
    category: 'digital_arrest',
    lang: 'en',
    tpl: 'URGENT NOTICE from {agency}: Your Aadhaar & mobile number are linked to a money laundering FIR. You are under Digital Arrest. Join Skype video call immediately and transfer {amt} to {upi} for RBI verification.',
  },
  {
    category: 'digital_arrest',
    lang: 'te',
    tpl: '{agency} అత్యవసర నోటీసు: మీ ఆధార్ మనీ లాండరింగ్ కేసులో ఉంది. మీరు డిజిటల్ అరెస్ట్‌లో ఉన్నారు. వీడియో కాల్‌లో ఉండి RBI వెరిఫికేషన్ కోసం {upi} కి {amt} పంపండి.',
  },
  {
    category: 'digital_arrest',
    lang: 'hi',
    tpl: '{agency} की तत्काल चेतावनी: आपका आधार मनी लॉन्ड्रिंग केस में जुड़ा है। आप डिजिटल अरेस्ट में हैं। वीडियो कॉल पर रहें और सत्यापन के लिए {upi} पर {amt} भेजें।',
  },

  // 5. challan_fraud / apk_malware
  {
    category: 'challan_fraud',
    lang: 'en',
    tpl: 'RTO Traffic Violation Notice: Vehicle fined {amt}. Download and install {apk} to view photo evidence and pay fine online.',
  },
  {
    category: 'challan_fraud',
    lang: 'en',
    tpl: 'You are cordially invited to our wedding! Download the digital invitation card {apk} to see venue details.',
  },
  {
    category: 'challan_fraud',
    lang: 'te',
    tpl: 'మా పెళ్లికి తప్పకుండా రండి! వేడుక వివరాలు చూడటానికి {apk} ఫైల్ డౌన్‌లోడ్ చేసి ఇన్‌స్టాల్ చేయండి.',
  },
  {
    category: 'challan_fraud',
    lang: 'hi',
    tpl: 'आपका {amt} का ई-चालान कटा है। फोटो देखने और चालान भरने के लिए {apk} डाउनलोड करके इंस्टॉल करें।',
  },

  // 6. sim_block_threat
  {
    category: 'sim_block_threat',
    lang: 'en',
    tpl: 'TRAI Final Alert: All mobile numbers registered on your ID will be disconnected in 2 hours due to abnormal usage. Press 1 or call {phone} immediately.',
  },
  {
    category: 'sim_block_threat',
    lang: 'hi',
    tpl: 'TRAI अंतिम चेतावनी: आपके नाम पर चल रहे सभी सिम कार्ड 2 घंटे में बंद कर दिए जाएंगे। तुरंत {phone} पर संपर्क करें।',
  },

  // 7. courier_customs
  {
    category: 'courier_customs',
    lang: 'en',
    tpl: '{courier} Alert: Your parcel containing 5 passports and MDMA drugs has been seized by Mumbai Customs. Call {phone} or pay {amt} clearance fee at {upi}.',
  },
  {
    category: 'courier_customs',
    lang: 'te',
    tpl: '{courier} అలర్ట్: మీ పేరుతో వచ్చిన పార్శిల్‌లో డ్రగ్స్ మరియు పాస్‌పోర్ట్‌లు ఉన్నాయని కస్టమ్స్ సీజ్ చేసింది. వెంటనే {phone} కి కాల్ చేయండి.',
  },

  // 8. job_task_scam
  {
    category: 'job_task_scam',
    lang: 'en',
    tpl: 'Work From Home Part-Time Job! Like YouTube videos & rate Google Maps to earn {amt} daily. Complete prepaid Telegram task via {upi} to unlock VIP bonus.',
  },
  {
    category: 'job_task_scam',
    lang: 'hi',
    tpl: 'घर बैठे पार्ट-टाइम जॉब! रोजाना 5 YouTube वीडियो लाइक करें और {amt} कमाएं। बोनस अनलॉक करने के लिए {upi} पर प्रीपेड टास्क पूरा करें।',
  },

  // 9. investment_fraud
  {
    category: 'investment_fraud',
    lang: 'en',
    tpl: 'SEBI Institutional VIP Trading Group: Guaranteed 300% profit in Upper Circuit stocks & IPO allotment! Join {url} and deposit {amt} to withdraw profits.',
  },
  {
    category: 'investment_fraud',
    lang: 'te',
    tpl: 'VIP స్టాక్ మార్కెట్ & IPO గ్రూప్: రోజుకు 200% గ్యారెంటీ లాభం! లాభాలు విత్‌డ్రా చేయడానికి {url} లో {amt} డిపాజిట్ చేయండి.',
  },

  // 10. remote_access_risk
  {
    category: 'remote_access_risk',
    lang: 'en',
    tpl: '{bank} Customer Support: To process your pending refund of {amt}, download AnyDesk or QuickSupport app and share the 9-digit code with {phone}.',
  },
  {
    category: 'remote_access_risk',
    lang: 'hi',
    tpl: '{bank} कस्टमर केयर: आपका {amt} रिफंड जारी करने के लिए Play Store से AnyDesk ऐप डाउनलोड करें और 9 अंकों का कोड {phone} पर बताएं।',
  },

  // 11. ai_impersonation
  {
    category: 'ai_impersonation',
    lang: 'en',
    tpl: 'Hi, my phone is damaged and I am stuck in a hospital emergency. Do not call this number, send {amt} urgently to my friend UPI {upi}, I will return tonight.',
  },
  {
    category: 'ai_impersonation',
    lang: 'te',
    tpl: 'నేను హాస్పిటల్ ఎమర్జెన్సీలో ఉన్నాను, నా ఫోన్ పనిచేయడం లేదు. ఈ నంబర్‌కు కాల్ చేయవద్దు, వెంటనే {upi} కి {amt} పంపండి.',
  },

  // 12. call_forwarding_trap
  {
    category: 'call_forwarding_trap',
    lang: 'en',
    tpl: '{courier} Delivery Agent: Your address is incomplete. Dial *401*{phone}# from your mobile to connect directly to the warehouse executive.',
  },

  // 13. loan_app_risk
  {
    category: 'loan_app_risk',
    lang: 'en',
    tpl: 'Instant Cash Loan {amt} in 2 minutes! Zero CIBIL check, zero paperwork. Install {apk} and allow Contacts & Gallery permission.',
  },

  // 14. lottery_prize / fake_scheme
  {
    category: 'lottery_prize',
    lang: 'en',
    tpl: 'KBC Official Winner! Your mobile won {amt} in Lucky Draw. Contact manager {phone} and pay GST processing fee to {upi}.',
  },
  {
    category: 'fake_scheme',
    lang: 'hi',
    tpl: 'प्रधानमंत्री मुफ्त योजना के तहत सभी नागरिकों को {amt} मिल रहे हैं। लाभ लेने के लिए {url} पर आधार और बैंक विवरण भरें।',
  },
];

// Hard-Negative Genuine Templates (Must classify as SAFE)
const GENUINE_TEMPLATES = [
  {
    category: 'genuine_txn',
    lang: 'en',
    tpl: 'Dear Customer, A/c XX4821 is debited by {amt} on 29-12-26 via UPI Ref 634918274612. If not done by you, call {bank} toll-free 1800-11-2211.',
  },
  {
    category: 'genuine_txn',
    lang: 'en',
    tpl: 'Rs. 1,250.00 credited to your {bank} A/c XX9034 on 29-12-26 from VPA rahul.sharma@okicici (UPI Ref 634991827364).',
  },
  {
    category: 'genuine_otp',
    lang: 'en',
    tpl: '482910 is your OTP for {bank} NetBanking login. Valid for 5 mins. DO NOT share this OTP with anyone including bank officials.',
  },
  {
    category: 'genuine_otp',
    lang: 'hi',
    tpl: 'आपके {bank} खाते के लेनदेन के लिए OTP 739104 है। कृपया इसे किसी के साथ साझा न करें, बैंक अधिकारी कभी OTP नहीं मांगते।',
  },
  {
    category: 'genuine_otp',
    lang: 'te',
    tpl: 'మీ {bank} లావాదేవీ కోసం OTP 591048. దయచేసి ఈ OTP ని ఎవరితోనూ పంచుకోవద్దు.',
  },
  {
    category: 'genuine_gov',
    lang: 'en',
    tpl: 'EPFO Alert: Your monthly PF contribution for Dec 2026 has been credited. Check passbook at https://passbook.epfindia.gov.in',
  },
  {
    category: 'genuine_courier',
    lang: 'en',
    tpl: '{courier} Update: Your package AWB 7849102938 is out for delivery today. Share delivery OTP 4912 only at the doorstep.',
  },
  {
    category: 'genuine_utility',
    lang: 'en',
    tpl: 'APSPDCL: Your electricity bill of {amt} for Service No 10492817 is due on 10-01-2027. Pay safely via official APSPDCL app or https://apspdcl.in',
  },
];

function pick(arr, idx) {
  return arr[idx % arr.length];
}

function obfuscate(text, seed) {
  if (seed % 7 === 0) {
    return text.replace(/UPI/g, 'U.P.I').replace(/KYC/g, 'K-Y-C').replace(/OTP/g, '0TP');
  }
  if (seed % 11 === 0) {
    return text.replace(/blocked/gi, 'b l o c k e d').replace(/arrest/gi, 'a r r e s t');
  }
  return text;
}

function fillTemplate(tpl, i) {
  return tpl
    .replace('{bank}', pick(BANKS, i))
    .replace('{app}', pick(APPS, i + 1))
    .replace('{amt}', pick(AMOUNTS, i + 2))
    .replace('{phone}', pick(PHONES, i + 3))
    .replace('{url}', pick(BAD_URLS, i + 4))
    .replace('{apk}', pick(APK_NAMES, i + 5))
    .replace('{upi}', pick(BAD_UPIS, i + 6))
    .replace('{time}', pick(TIMES, i + 7))
    .replace('{agency}', pick(AGENCIES, i + 8))
    .replace('{courier}', pick(COURIERS, i + 9));
}

const rows = [];
let id = 1;

// Generate 9,000 Scam Samples
for (let i = 0; i < 9000; i++) {
  const item = SCAM_TEMPLATES[i % SCAM_TEMPLATES.length];
  const raw = fillTemplate(item.tpl, i);
  const text = obfuscate(raw, i);
  rows.push({
    id: `SCAM_${String(id++).padStart(5, '0')}`,
    label: 1,
    verdict: ['challan_fraud', 'digital_arrest', 'call_forwarding_trap'].includes(item.category)
      ? 'critical'
      : 'scam',
    category: item.category,
    lang: item.lang,
    text,
  });
}

// Generate 3,200 Genuine Hard-Negative Samples
for (let i = 0; i < 3200; i++) {
  const item = GENUINE_TEMPLATES[i % GENUINE_TEMPLATES.length];
  const text = fillTemplate(item.tpl, i * 3);
  rows.push({
    id: `SAFE_${String(id++).padStart(5, '0')}`,
    label: 0,
    verdict: 'safe',
    category: item.category,
    lang: item.lang,
    text,
  });
}

const outDir = path.resolve('datasets');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'scam_shield_12k.jsonl');
fs.writeFileSync(outFile, rows.map((r) => JSON.stringify(r)).join('\n'), 'utf8');

console.log(`Generated ${rows.length} benchmark messages at ${outFile}`);