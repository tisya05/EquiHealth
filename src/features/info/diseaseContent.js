// Disease information shown in the app. English text is taken from the
// EquiHealth condition documents (backend/data/diseases/*.md), the same ones
// the "Ask" assistant answers from. Hindi is a translation of that text and
// NEEDS REVIEW by a native speaker before real users.

export const DISEASE_CONTENT = {
  hypertension: {
    sections: [
      {
        key: 'overview',
        icon: 'information-circle-outline',
        en: {
          title: 'What is high blood pressure?',
          body: [
            "High blood pressure, or hypertension, is a common condition that affects the body's arteries.",
            'In hypertension, the force of blood pushing against artery walls is too high. Your heart is working harder than normal to circulate blood.'
          ]
        },
        hi: {
          title: 'उच्च रक्तचाप क्या है?',
          body: [
            'उच्च रक्तचाप (हाइपरटेंशन) एक आम स्थिति है जो शरीर की धमनियों को प्रभावित करती है।',
            'इसमें धमनियों की दीवारों पर खून का दबाव बहुत ज़्यादा होता है। खून को पूरे शरीर में पहुंचाने के लिए आपके दिल को सामान्य से ज़्यादा मेहनत करनी पड़ती है।'
          ]
        }
      },
      {
        key: 'numbers',
        icon: 'pulse-outline',
        en: {
          title: 'The two numbers',
          body: [
            'The top number (systolic) is the pressure on your artery walls when your heart contracts.',
            'The bottom number (diastolic) is the pressure between beats, when your heart relaxes.',
            'Blood pressure is measured in millimeters of mercury (mm Hg). Normal blood pressure is lower than 120/80.',
            'In the U.S., high blood pressure means a top number of 130 or higher, or a bottom number of 80 or higher.'
          ]
        },
        hi: {
          title: 'दो संख्याएं',
          body: [
            'ऊपरी संख्या (सिस्टोलिक) वह दबाव है जब आपका दिल सिकुड़ता है।',
            'निचली संख्या (डायस्टोलिक) दो धड़कनों के बीच का दबाव है, जब दिल आराम करता है।',
            'रक्तचाप मिलीमीटर ऑफ़ मरकरी (mm Hg) में मापा जाता है। सामान्य रक्तचाप 120/80 से कम होता है।',
            'अमेरिका में ऊपरी संख्या 130 या ज़्यादा, या निचली संख्या 80 या ज़्यादा होने पर उच्च रक्तचाप माना जाता है।'
          ]
        }
      },
      {
        key: 'types',
        icon: 'git-branch-outline',
        en: {
          title: 'Types of hypertension',
          body: [
            'Primary hypertension: the cause could be genetic or from family history.',
            'Secondary hypertension: the cause could be a medicine or another medical condition.'
          ]
        },
        hi: {
          title: 'उच्च रक्तचाप के प्रकार',
          body: [
            'प्राथमिक उच्च रक्तचाप: कारण आनुवंशिक या पारिवारिक इतिहास हो सकता है।',
            'द्वितीयक उच्च रक्तचाप: कारण कोई दवा या कोई दूसरी बीमारी हो सकती है।'
          ]
        }
      },
      {
        key: 'lifestyle',
        icon: 'leaf-outline',
        tone: 'green',
        en: {
          title: 'Lifestyle changes',
          body: [
            'Quit smoking.',
            'Exercise daily.',
            'Eat a healthy diet. Leafy greens such as spinach can help relax the arteries. Berries contain high amounts of antioxidants. Nuts and seeds are also good choices.'
          ]
        },
        hi: {
          title: 'जीवनशैली में बदलाव',
          body: [
            'धूम्रपान छोड़ें।',
            'रोज़ व्यायाम करें।',
            'स्वस्थ भोजन करें। पालक जैसी हरी पत्तेदार सब्ज़ियां धमनियों को आराम देने में मदद कर सकती हैं। बेरीज़ में भरपूर एंटीऑक्सीडेंट होते हैं। मेवे और बीज भी अच्छे विकल्प हैं।'
          ]
        }
      }
    ],
    sources: [
      { label: 'Cleveland Clinic', url: 'https://my.clevelandclinic.org/health/diseases/4314-hypertension-high-blood-pressure' },
      { label: 'Mayo Clinic', url: 'https://www.mayoclinic.org/diseases-conditions/high-blood-pressure/symptoms-causes/syc-20373410' },
      { label: 'World Health Organization', url: 'https://www.who.int/news-room/fact-sheets/detail/hypertension' }
    ]
  },
  diabetes: {
    sections: [
      {
        key: 'overview',
        icon: 'information-circle-outline',
        en: {
          title: 'What is diabetes?',
          body: [
            'Diabetes is a long-term condition that affects how the body controls blood glucose (blood sugar).',
            "Glucose is the body's main source of energy. Insulin is a hormone made by the pancreas that helps glucose enter cells to be used for energy.",
            'In diabetes, the body does not make enough insulin or cannot use it well, so blood sugar stays high.'
          ]
        },
        hi: {
          title: 'मधुमेह क्या है?',
          body: [
            'मधुमेह एक लंबे समय तक रहने वाली स्थिति है जो इस पर असर डालती है कि शरीर खून में ग्लूकोज़ (शुगर) को कैसे नियंत्रित करता है।',
            'ग्लूकोज़ शरीर की ऊर्जा का मुख्य स्रोत है। इंसुलिन अग्न्याशय (पैंक्रियास) में बनने वाला हार्मोन है, जो ग्लूकोज़ को कोशिकाओं में जाने में मदद करता है ताकि उससे ऊर्जा मिले।',
            'मधुमेह में शरीर पर्याप्त इंसुलिन नहीं बनाता या उसका ठीक से उपयोग नहीं कर पाता, इसलिए ब्लड शुगर ज़्यादा रहती है।'
          ]
        }
      },
      {
        key: 'insulin',
        icon: 'water-outline',
        en: {
          title: 'What insulin does',
          body: [
            'Insulin is made by beta cells in the pancreas.',
            'It helps control blood sugar by letting glucose enter cells, and by controlling how glucose is made and stored.'
          ]
        },
        hi: {
          title: 'इंसुलिन क्या करता है',
          body: [
            'इंसुलिन अग्न्याशय की बीटा कोशिकाओं में बनता है।',
            'यह ग्लूकोज़ को कोशिकाओं में जाने देकर, और ग्लूकोज़ के बनने व जमा होने को नियंत्रित करके, ब्लड शुगर को काबू में रखने में मदद करता है।'
          ]
        }
      },
      {
        key: 'type2',
        icon: 'body-outline',
        en: {
          title: 'Type 2 diabetes',
          body: [
            "The body's cells stop responding well to insulin (insulin resistance), and the pancreas cannot make enough insulin to make up for it, so blood sugar rises.",
            'It is the most common type of diabetes.'
          ]
        },
        hi: {
          title: 'टाइप 2 मधुमेह',
          body: [
            'शरीर की कोशिकाएं इंसुलिन पर ठीक से असर नहीं दिखातीं (इंसुलिन प्रतिरोध), और अग्न्याशय इसकी भरपाई के लिए पर्याप्त इंसुलिन नहीं बना पाता, इसलिए ब्लड शुगर बढ़ जाती है।',
            'यह मधुमेह का सबसे आम प्रकार है।'
          ]
        }
      },
      {
        key: 'type1',
        icon: 'shield-outline',
        en: {
          title: 'Type 1 diabetes',
          body: [
            "The body's immune system attacks the insulin-making cells of the pancreas, so the body makes little or no insulin.",
            'It can start at any age and needs insulin treatment.'
          ]
        },
        hi: {
          title: 'टाइप 1 मधुमेह',
          body: [
            'शरीर की प्रतिरक्षा प्रणाली अग्न्याशय की इंसुलिन बनाने वाली कोशिकाओं पर हमला करती है, इसलिए शरीर बहुत कम या बिल्कुल इंसुलिन नहीं बनाता।',
            'यह किसी भी उम्र में शुरू हो सकता है और इसके लिए इंसुलिन का इलाज ज़रूरी है।'
          ]
        }
      },
      {
        key: 'gestational',
        icon: 'heart-outline',
        en: {
          title: 'Gestational diabetes',
          body: [
            'This develops during pregnancy, usually in the second or third trimester, when the body cannot make enough insulin for the extra need.',
            'It often gets better after pregnancy, but it raises the chance of Type 2 diabetes later in life.'
          ]
        },
        hi: {
          title: 'गर्भावधि मधुमेह',
          body: [
            'यह गर्भावस्था के दौरान होता है, अक्सर दूसरी या तीसरी तिमाही में, जब शरीर बढ़ी हुई ज़रूरत के लिए पर्याप्त इंसुलिन नहीं बना पाता।',
            'यह अक्सर गर्भावस्था के बाद ठीक हो जाता है, लेकिन आगे चलकर टाइप 2 मधुमेह का खतरा बढ़ाता है।'
          ]
        }
      }
    ],
    sources: []
  }
};

// Blood pressure categories (American College of Cardiology / American Heart
// Association), from the hypertension document.
export const BP_CATEGORIES = [
  { key: 'normal', en: { name: 'Normal', range: 'Lower than 120/80' }, hi: { name: 'सामान्य', range: '120/80 से कम' } },
  { key: 'elevated', en: { name: 'Elevated', range: 'Top 120–129 and bottom below 80' }, hi: { name: 'बढ़ा हुआ', range: 'ऊपरी 120–129 और निचली 80 से कम' } },
  { key: 'stage1', en: { name: 'Stage 1 hypertension', range: 'Top 130–139 or bottom 80–89' }, hi: { name: 'स्टेज 1 उच्च रक्तचाप', range: 'ऊपरी 130–139 या निचली 80–89' } },
  { key: 'stage2', en: { name: 'Stage 2 hypertension', range: 'Top 140 or higher, or bottom 90 or higher' }, hi: { name: 'स्टेज 2 उच्च रक्तचाप', range: 'ऊपरी 140 या ज़्यादा, या निचली 90 या ज़्यादा' } }
];

export function bpCategory(systolic, diastolic) {
  if (!(systolic > 0) || !(diastolic > 0)) return null;
  if (systolic >= 140 || diastolic >= 90) return 'stage2';
  if (systolic >= 130 || diastolic >= 80) return 'stage1';
  if (systolic >= 120) return 'elevated';
  return 'normal';
}
