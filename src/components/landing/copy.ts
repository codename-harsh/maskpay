// Both languages live side by side so a change to one is hard to forget.
export type Lang = "en" | "hi";
type Stop = { title: string; text: string };
type Copy = {
  nav: { how: string; who: string; faq: string; studio: string; other: string };
  motion: [on: string, off: string];
  play: string;
  make: string;
  how: string;
  audience: string;
  stops: Stop[];
  who: { title: string; text: string; head: string[]; rows: string[][] };
  faq: { title: string; items: string[][] };
  end: string;
};

export const copy: Record<Lang, Copy> = {
  en: {
    nav: {
      how: "How it works",
      who: "Who sees what",
      faq: "Questions",
      studio: "Open studio",
      other: "हिन्दी",
    },
    motion: ["Motion on", "Motion off"],
    play: "Your device asked for less motion. Play the full film",
    make: "Make my QR",
    how: "See how it works",
    audience:
      "For freelancers, sellers and groups who share their QR in chats.",
    stops: [
      {
        title: "A UPI QR you can switch off.",
        text: "Share a QR that hides your UPI ID, expires on time and stops when you say so.",
      },
      {
        title: "Your normal QR gives away your ID.",
        text: "Anyone with a photo of it can read your UPI ID. Sometimes that is your phone number. You can’t take it back.",
      },
      {
        title: "MaskPay covers it.",
        text: "The new QR holds a private link. Your ID is locked in your browser, and our server never gets the key.",
      },
      {
        title: "You set the limit.",
        text: "Pick how long it works and how many times. Each payer who continues uses one. At the limit, it stops.",
      },
      {
        title: "Then switch it off.",
        text: "One tap closes the link, even in old screenshots. Someone who already opened it may still have your ID.",
      },
      {
        title: "Now make yours.",
        text: "No sign-up and no app. On a computer? This board is a real QR. Scan it to continue on your phone.",
      },
    ],
    who: {
      title: "Who sees what",
      text: "A hidden ID still has to reach the person paying you. This is exactly when that happens.",
      head: ["Person", "Can see", "Cannot see"],
      rows: [
        [
          "Has a photo of your QR",
          "A web link",
          "Your UPI ID, until they open the link and continue",
        ],
        [
          "Opens the link",
          "The name, amount and note you typed, and your bank handle",
          "Your UPI ID",
        ],
        [
          "Taps Continue",
          "Your UPI ID. Their app may show your registered name",
          "Your other passes",
        ],
        [
          "MaskPay’s server",
          "Expiry time, limits and use count",
          "Your UPI ID, name, amount and note",
        ],
      ],
    },
    faq: {
      title: "Questions",
      items: [
        [
          "How does someone pay me?",
          "They scan with the phone camera, check the request and tap Continue. Their UPI app opens with the details filled in. Some UPI apps can’t scan web links, so ask them to use the camera.",
        ],
        [
          "What if my QR gets forwarded?",
          "Ask for a 4-digit code when you make the pass, and send the code separately. Five wrong tries lock the pass. You can also switch it off or replace it at any time.",
        ],
        [
          "Can MaskPay read my UPI ID?",
          "No. Your browser locks the details before sending them. The key sits in the part of the link after the # sign, which browsers don’t send to servers. The code is public, so anyone can check this.",
        ],
        [
          "Does MaskPay handle my money?",
          "No. It only prepares the request. The payment happens in the UPI app, and only your bank can confirm that money arrived. MaskPay never asks for your PIN.",
        ],
        [
          "How do I know someone paid?",
          "The payer can tap I’ve paid and send you the 12-digit UTR from their UPI app. It shows up in the studio. Find it in your bank or UPI app, then mark it received. A UTR on its own is not proof.",
        ],
        [
          "What stays on my phone or laptop?",
          "Recent passes, confirmed UTRs, saved profiles and templates stay in this browser. Anyone who can use the browser can see them. The studio has one button that switches off your passes and erases everything.",
        ],
      ],
    },
    end: "Keep your ID to yourself.",
  },
  hi: {
    nav: {
      how: "कैसे काम करता है",
      who: "किसे क्या दिखता है",
      faq: "सवाल",
      studio: "स्टूडियो खोलें",
      other: "English",
    },
    motion: ["एनिमेशन चालू", "एनिमेशन बंद"],
    play: "आपके डिवाइस ने कम एनिमेशन माँगा है। पूरी फ़िल्म चलाएँ",
    make: "मेरा QR बनाएँ",
    how: "कैसे काम करता है",
    audience: "उन फ़्रीलांसरों, दुकानदारों और ग्रुप के लिए जो चैट में QR भेजते हैं।",
    stops: [
      {
        title: "ऐसा UPI QR जिसे आप बंद कर सकें।",
        text: "ऐसा QR भेजें जो आपकी UPI ID छिपाए, समय पर ख़त्म हो और आपके कहने पर रुक जाए।",
      },
      {
        title: "आम QR आपकी ID दिखा देता है।",
        text: "जिसके पास उसकी फ़ोटो है, वह आपकी UPI ID पढ़ सकता है। कई बार वही आपका फ़ोन नंबर होता है।",
      },
      {
        title: "MaskPay उसे ढक देता है।",
        text: "नए QR में एक निजी लिंक होता है। आपकी ID आपके ब्राउज़र में लॉक होती है और चाबी हमारे सर्वर को नहीं मिलती।",
      },
      {
        title: "सीमा आप तय करें।",
        text: "कितनी देर और कितनी बार चलेगा, आप चुनें। सीमा पूरी होते ही यह रुक जाता है।",
      },
      {
        title: "फिर इसे बंद कर दें।",
        text: "एक टैप में लिंक बंद, पुराने स्क्रीनशॉट में भी। जो पहले ही खोल चुका है, उसके पास आपकी ID हो सकती है।",
      },
      {
        title: "अब अपना बनाएँ।",
        text: "न साइन-अप, न ऐप। कंप्यूटर पर हैं? यह बोर्ड असली QR है, इसे स्कैन करके फ़ोन पर जारी रखें।",
      },
    ],
    who: {
      title: "किसे क्या दिखता है",
      text: "पैसे देने वाले तक आपकी ID पहुँचनी ही है। ऐसा ठीक कब होता है, यहाँ देखें।",
      head: ["कौन", "क्या दिखता है", "क्या नहीं दिखता"],
      rows: [
        [
          "जिसके पास QR की फ़ोटो है",
          "एक वेब लिंक",
          "आपकी UPI ID, जब तक वह लिंक खोलकर आगे न बढ़े",
        ],
        ["जो लिंक खोलता है", "आपका लिखा नाम, रकम, नोट और बैंक हैंडल", "आपकी UPI ID"],
        [
          "जो आगे बढ़ता है",
          "आपकी UPI ID। उसका ऐप आपका रजिस्टर्ड नाम भी दिखा सकता है",
          "आपके बाकी पास",
        ],
        [
          "MaskPay का सर्वर",
          "समय, सीमा और इस्तेमाल की गिनती",
          "आपकी UPI ID, नाम, रकम और नोट",
        ],
      ],
    },
    faq: {
      title: "सवाल",
      items: [
        [
          "कोई मुझे पैसे कैसे भेजेगा?",
          "वह फ़ोन के कैमरे से स्कैन करे, जानकारी देखे और आगे बढ़े। उसका UPI ऐप भरी हुई जानकारी के साथ खुल जाएगा। कुछ UPI ऐप वेब लिंक स्कैन नहीं करते, इसलिए कैमरा इस्तेमाल करने को कहें।",
        ],
        [
          "अगर मेरा QR आगे भेज दिया गया तो?",
          "पास बनाते समय 4 अंकों का कोड चुनें और उसे अलग से भेजें। पाँच ग़लत कोशिशों पर पास लॉक हो जाता है। आप इसे कभी भी बंद या बदल सकते हैं।",
        ],
        [
          "क्या MaskPay मेरी UPI ID पढ़ सकता है?",
          "नहीं। आपका ब्राउज़र जानकारी को भेजने से पहले लॉक करता है। चाबी लिंक में # के बाद रहती है, जिसे ब्राउज़र सर्वर को नहीं भेजता। कोड सार्वजनिक है, कोई भी जाँच सकता है।",
        ],
        [
          "क्या MaskPay मेरे पैसे संभालता है?",
          "नहीं। यह सिर्फ़ अनुरोध तैयार करता है। भुगतान UPI ऐप में होता है और पैसे आने की पुष्टि सिर्फ़ आपका बैंक करता है। MaskPay कभी PIN नहीं माँगता।",
        ],
        [
          "मुझे कैसे पता चलेगा कि पैसे आ गए?",
          "पैसे भेजने वाला अपने UPI ऐप से 12 अंकों का UTR आपको भेज सकता है। वह स्टूडियो में दिखता है। उसे अपने बैंक या UPI ऐप में मिलाएँ, फिर पुष्टि करें। सिर्फ़ UTR सबूत नहीं है।",
        ],
        [
          "मेरे फ़ोन या लैपटॉप पर क्या रहता है?",
          "हाल के पास, पक्के किए गए UTR, प्रोफ़ाइल और टेम्पलेट इसी ब्राउज़र में रहते हैं। स्टूडियो के एक बटन से सारे पास बंद होकर सब कुछ मिट जाता है।",
        ],
      ],
    },
    end: "अपनी ID अपने पास रखें।",
  },
};
