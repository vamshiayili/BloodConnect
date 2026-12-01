import React, { createContext, useContext, useState } from 'react';

const translations = {
  en: {
    brand: 'BloodConnect',
    tagline: 'Find Blood. Connect Donors. Save Lives.',
    heroHeadline: 'Every Second Matters. Every Drop Saves Lives.',
    heroSub:
      'Discover administrator-verified licensed blood banks and willing voluntary donors nearby during medical emergencies. Non-commercial, safety-first coordination.',
    ctaRequestBlood: 'Request Blood',
    ctaBecomeDonor: 'Become a Donor',
    navHome: 'Home',
    navFindDonors: 'Find Donors',
    navFindBanks: 'Find Blood Banks',
    navLiveIntel: 'Live Intel',
    navHowItWorks: 'How It Works',
    navAbout: 'About',
    navContact: 'Contact',
    navLogin: 'Login',
    navRegister: 'Register',
    navDashboard: 'Dashboard',
    navNotifications: 'Notifications',
    navProfile: 'Profile',
    navLogout: 'Logout',
    safetyNotice:
      'Important: BloodConnect is strictly non-commercial. Blood collection, testing, cross-matching, storage, and transfusion are performed exclusively by licensed blood banks and qualified medical professionals.',
    donorEligibilityDisclaimer:
      'Donor availability reflects willingness only. Final medical eligibility must be assessed by qualified personnel at a licensed blood bank.',
    searchPlaceholderCity: 'Enter city (e.g., Hyderabad)',
    loading: 'Loading...',
    noData: 'No records found.'
  },
  te: {
    brand: 'బ్లడ్‌కనెక్ట్ (BloodConnect)',
    tagline: 'రక్తాన్ని కనుగొనండి. దాతలను కలపండి. ప్రాణాలను కాపాడండి.',
    heroHeadline: 'ప్రతి సెకను విలువైనది. ప్రతి రక్తపు బొట్టు ప్రాణాన్ని కాపాడుతుంది.',
    heroSub:
      'అత్యవసర పరిస్థితుల్లో ధృవీకరించబడిన లైసెన్స్ పొందిన బ్లడ్ బ్యాంకులు మరియు స్వచ్ఛంద రక్తదాతలను సమీపంలో త్వరగా కనుగొనండి. పూర్తిగా ఉచిత సేవా సమన్వయం.',
    ctaRequestBlood: 'రక్తం కోసం అభ్యర్థించండి',
    ctaBecomeDonor: 'రక్తదాతగా నమోదు కండి',
    navHome: 'హోమ్',
    navFindDonors: 'దాతలను కనుగొనండి',
    navFindBanks: 'బ్లడ్ బ్యాంకులు',
    navLiveIntel: 'లైవ్ ఇంటెల్',
    navHowItWorks: 'ఎలా పనిచేస్తుంది',
    navAbout: 'మా గురించి',
    navContact: 'సంప్రదించండి',
    navLogin: 'లాగిన్',
    navRegister: 'నమోదు',
    navDashboard: 'డాష్‌బోర్డ్',
    navNotifications: 'నోటిఫికేషన్లు',
    navProfile: 'ప్రొఫైల్',
    navLogout: 'లాగ్ అవుట్',
    safetyNotice:
      'ముఖ్య గమనిక: బ్లడ్‌కనెక్ట్ రక్త విక్రయ వేదిక కాదు. రక్త సేకరణ, పరీక్షలు, నిల్వ మరియు మార్పిడి లైసెన్స్ పొందిన బ్లడ్ బ్యాంకులు మరియు వైద్య నిపుణుల ఆధ్వర్యంలో మాత్రమే జరుగుతాయి.',
    donorEligibilityDisclaimer:
      'దాత అందుబాటులో ఉండటం స్వచ్ఛంద అంగీకారాన్ని మాత్రమే సూచిస్తుంది. వైద్య అర్హతను లైసెన్స్ పొందిన బ్లడ్ బ్యాంకు సిబ్బంది పరీక్షిస్తారు.',
    searchPlaceholderCity: 'నగరం పేరు నమోదు చేయండి (ఉదా: Hyderabad)',
    loading: 'లోడ్ అవుతోంది...',
    noData: 'వివరాలు కనుగొనబడలేదు.'
  }
};

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => localStorage.getItem('bc_lang') || 'en');

  const changeLanguage = (lang) => {
    const next = lang === 'te' ? 'te' : 'en';
    setLanguage(next);
    localStorage.setItem('bc_lang', next);
  };

  const t = (key) => translations[language]?.[key] || translations.en[key] || key;

  return (
    <LanguageContext.Provider value={{ language, changeLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
