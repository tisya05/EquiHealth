// Curated meal suggestions for hypertension and diabetes (South Asian home food).
//
// STATUS: starter content written from general public guidance (DASH-style
// eating for blood pressure; ADA "plate method" for diabetes; WHO salt < 5 g a
// day). NEEDS REVIEW BY A REGISTERED DIETITIAN before real users.
//
// Each option lists the conditions it suits. The plan for a person only uses
// options that suit ALL of their conditions.

const BOTH = ['hypertension', 'diabetes'];

export const MEALS = {
  breakfast: [
    { id: 'oats-upma', conditions: BOTH, veg: true,
      en: { name: 'Vegetable oats upma with cucumber raita', why: 'Oats and vegetables give fibre; use little salt.' },
      hi: { name: 'सब्ज़ी ओट्स उपमा और खीरा रायता', why: 'ओट्स और सब्ज़ियों में फाइबर है; नमक कम डालें।' } },
    { id: 'moong-chilla', conditions: BOTH, veg: true,
      en: { name: 'Moong dal chilla with mint chutney', why: 'Protein from dal keeps sugar steady.' },
      hi: { name: 'मूंग दाल चीला और पुदीना चटनी', why: 'दाल का प्रोटीन शुगर को स्थिर रखता है।' } },
    { id: 'ragi-dosa', conditions: BOTH, veg: true,
      en: { name: 'Ragi dosa with vegetable sambar', why: 'Ragi (finger millet) is a whole grain; keep sambar low in salt.' },
      hi: { name: 'रागी डोसा और सब्ज़ी सांभर', why: 'रागी साबुत अनाज है; सांभर में नमक कम रखें।' } },
    { id: 'besan-chilla', conditions: BOTH, veg: true,
      en: { name: 'Besan chilla with tomato-onion salad', why: 'Gram flour has protein and fibre.' },
      hi: { name: 'बेसन चीला और टमाटर-प्याज़ सलाद', why: 'बेसन में प्रोटीन और फाइबर है।' } },
    { id: 'egg-toast', conditions: BOTH, veg: false,
      en: { name: 'Boiled eggs with whole-wheat toast and tomato', why: 'Eggs add protein; choose whole-wheat bread.' },
      hi: { name: 'उबले अंडे, आटे की ब्रेड टोस्ट और टमाटर', why: 'अंडे में प्रोटीन है; आटे की ब्रेड चुनें।' } }
  ],
  lunch: [
    { id: 'roti-dal-sabzi', conditions: BOTH, veg: true,
      en: { name: '2 small millet or whole-wheat rotis, dal, mixed vegetables, salad', why: 'Half the plate vegetables, a quarter dal, a quarter roti.' },
      hi: { name: '2 छोटी मिलेट या आटे की रोटी, दाल, मिक्स सब्ज़ी, सलाद', why: 'आधी थाली सब्ज़ी, चौथाई दाल, चौथाई रोटी।' } },
    { id: 'rajma-brown-rice', conditions: BOTH, veg: true,
      en: { name: 'Small bowl of brown rice with rajma and cucumber salad', why: 'Beans give fibre and protein; keep rice to one small bowl.' },
      hi: { name: 'छोटी कटोरी ब्राउन राइस, राजमा और खीरा सलाद', why: 'राजमा में फाइबर और प्रोटीन है; चावल एक छोटी कटोरी।' } },
    { id: 'jowar-palak', conditions: BOTH, veg: true,
      en: { name: 'Jowar roti with palak dal and bhindi sabzi', why: 'Jowar is a whole grain; spinach and okra add fibre.' },
      hi: { name: 'ज्वार की रोटी, पालक दाल और भिंडी', why: 'ज्वार साबुत अनाज है; पालक और भिंडी में फाइबर है।' } },
    { id: 'fish-curry', conditions: BOTH, veg: false,
      en: { name: 'Fish curry made with little oil, small rice portion, sautéed greens', why: 'Fish is a lean protein that is good for the heart.' },
      hi: { name: 'कम तेल में मछली करी, थोड़ा चावल, हरी सब्ज़ी', why: 'मछली दिल के लिए अच्छा, हल्का प्रोटीन है।' } }
  ],
  snack: [
    { id: 'roasted-chana', conditions: BOTH, veg: true,
      en: { name: 'Roasted chana, unsalted', why: 'Protein and fibre, without the salt of namkeen.' },
      hi: { name: 'भुने चने, बिना नमक', why: 'नमकीन की जगह प्रोटीन और फाइबर।' } },
    { id: 'whole-fruit', conditions: BOTH, veg: true,
      en: { name: 'One whole fruit: guava, apple or orange', why: 'Whole fruit, not juice, keeps the fibre.' },
      hi: { name: 'एक पूरा फल: अमरूद, सेब या संतरा', why: 'जूस नहीं, पूरा फल; इसमें फाइबर रहता है।' } },
    { id: 'chaas', conditions: BOTH, veg: true,
      en: { name: 'Buttermilk (chaas) with roasted cumin, no added salt', why: 'Low-fat dairy; cumin adds taste instead of salt.' },
      hi: { name: 'भुने जीरे वाली छाछ, बिना नमक', why: 'कम वसा वाला दूध; नमक की जगह जीरे का स्वाद।' } },
    { id: 'banana-nuts', conditions: ['hypertension'], veg: true,
      en: { name: 'A banana with a few unsalted nuts', why: 'Banana has potassium, which helps blood pressure.' },
      hi: { name: 'एक केला और कुछ बिना नमक के मेवे', why: 'केले में पोटैशियम है, जो रक्तचाप में मदद करता है।' } },
    { id: 'sprouts-salad', conditions: BOTH, veg: true,
      en: { name: 'Sprouts salad with lemon', why: 'Lemon gives flavour without salt; sprouts give protein.' },
      hi: { name: 'नींबू वाला अंकुरित सलाद', why: 'नींबू से बिना नमक स्वाद; अंकुरित में प्रोटीन।' } }
  ],
  dinner: [
    { id: 'millet-khichdi', conditions: BOTH, veg: true,
      en: { name: 'Moong dal and millet khichdi with vegetables, and curd', why: 'Light, high in fibre; go easy on salt and ghee.' },
      hi: { name: 'मूंग दाल और मिलेट की सब्ज़ी वाली खिचड़ी, दही', why: 'हल्की, फाइबर भरपूर; नमक और घी कम।' } },
    { id: 'roti-lauki-paneer', conditions: BOTH, veg: true,
      en: { name: '2 rotis, lauki sabzi and low-fat paneer bhurji', why: 'Gourd vegetables are light; paneer adds protein.' },
      hi: { name: '2 रोटी, लौकी की सब्ज़ी और कम वसा वाला पनीर भुर्जी', why: 'लौकी हल्की है; पनीर से प्रोटीन।' } },
    { id: 'sambar-millet', conditions: BOTH, veg: true,
      en: { name: 'Vegetable sambar with one cup of cooked millet or brown rice', why: 'Lots of vegetables with a measured portion of grain.' },
      hi: { name: 'सब्ज़ी सांभर और एक कप पका मिलेट या ब्राउन राइस', why: 'भरपूर सब्ज़ी और नपा हुआ अनाज।' } },
    { id: 'chicken-stew', conditions: BOTH, veg: false,
      en: { name: 'Chicken and vegetable stew with one roti', why: 'Lean protein with vegetables; cook with little oil.' },
      hi: { name: 'चिकन और सब्ज़ी का स्टू, एक रोटी', why: 'सब्ज़ियों के साथ हल्का प्रोटीन; कम तेल में बनाएं।' } }
  ]
};

export const LIMITS = {
  hypertension: [
    { en: 'Added salt: under 1 teaspoon (5 g) a day in total, including cooking', hi: 'ऊपर से नमक: पूरे दिन में 1 छोटे चम्मच (5 ग्राम) से कम, खाना पकाने समेत' },
    { en: 'Pickles (achar), papad and chutneys with salt', hi: 'अचार, पापड़ और नमक वाली चटनी' },
    { en: 'Namkeen, chips and packaged snacks', hi: 'नमकीन, चिप्स और पैकेट वाले स्नैक्स' },
    { en: 'Instant noodles, packaged soups and processed meats', hi: 'इंस्टेंट नूडल्स, पैकेट सूप और प्रोसेस्ड मीट' },
    { en: 'Salty sauces like soy sauce and ketchup', hi: 'सोया सॉस और केचप जैसी नमकीन सॉस' }
  ],
  diabetes: [
    { en: 'Sweets (mithai) and sugar in tea or coffee', hi: 'मिठाई और चाय या कॉफी में चीनी' },
    { en: 'Sugary drinks and fruit juice', hi: 'मीठे पेय और फलों का जूस' },
    { en: 'Large portions of white rice, maida, naan and white bread', hi: 'ज़्यादा सफेद चावल, मैदा, नान और सफेद ब्रेड' },
    { en: 'Fried snacks like samosa and pakora', hi: 'समोसा, पकौड़े जैसे तले स्नैक्स' },
    { en: 'Large portions of potato', hi: 'ज़्यादा आलू' }
  ]
};

export const TIPS = {
  hypertension: [
    { en: 'Flavour food with lemon, herbs and spices instead of salt.', hi: 'नमक की जगह नींबू, हर्ब्स और मसालों से स्वाद दें।' },
    { en: 'Eat vegetables and fruit at every meal.', hi: 'हर भोजन में सब्ज़ी और फल खाएं।' }
  ],
  diabetes: [
    { en: 'Plate: half vegetables, a quarter protein, a quarter whole grains or millets.', hi: 'थाली: आधी सब्ज़ी, चौथाई प्रोटीन, चौथाई साबुत अनाज या मिलेट।' },
    { en: 'Eat at regular times, and pair grains with protein.', hi: 'समय पर खाएं, और अनाज के साथ प्रोटीन लें।' }
  ]
};

export const MEAL_ORDER = ['breakfast', 'lunch', 'snack', 'dinner'];

// Day number (local) used to rotate suggestions so they change daily.
export const dayNumber = (date = new Date()) =>
  Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())) / 86400000);

// Plan for a person: for each meal, options suiting ALL their conditions
// (and vegetarian if asked), rotated by day. `picks` = { meal: optionId } the
// person chose today.
export function planFor({ conditions, vegOnly = false, date = new Date(), picks = {} }) {
  const conds = conditions?.length ? conditions : ['hypertension'];
  const day = dayNumber(date);
  return MEAL_ORDER.map((meal) => {
    const options = MEALS[meal].filter((o) => conds.every((c) => o.conditions.includes(c)) && (!vegOnly || o.veg));
    if (!options.length) return { meal, main: null, others: [] };
    const start = day % options.length;
    const rotated = [...options.slice(start), ...options.slice(0, start)];
    const picked = rotated.find((o) => o.id === picks[meal]);
    const main = picked || rotated[0];
    return { meal, main, others: rotated.filter((o) => o.id !== main.id).slice(0, 2) };
  });
}

export function limitsFor(conditions) {
  return (conditions || []).filter((c) => LIMITS[c]).map((c) => ({ condition: c, items: LIMITS[c] }));
}

export function tipsFor(conditions) {
  return (conditions || []).filter((c) => TIPS[c]).flatMap((c) => TIPS[c]);
}
