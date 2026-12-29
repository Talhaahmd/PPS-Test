import React from 'react'
// Original vector illustration of a security guard. Replace with a photo if one is supplied.
export default function Guard(props){
  return <svg viewBox="0 0 370 500" aria-hidden="true" {...props}>
    <defs>
      <linearGradient id="gShirt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1c3f6e"/><stop offset=".55" stopColor="#0f2a4f"/><stop offset="1" stopColor="#081a33"/></linearGradient>
      <linearGradient id="gCap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1b3860"/><stop offset="1" stopColor="#0a1a31"/></linearGradient>
      <linearGradient id="gSkin" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#c59478"/><stop offset=".6" stopColor="#b07e63"/><stop offset="1" stopColor="#8f6350"/></linearGradient>
    </defs>
    {/* neck */}
    <path d="M151 150h68v70q-34 26-68 0z" fill="url(#gSkin)"/>
    <path d="M151 168q34 30 68 0v20q-34 28-68 0z" fill="#000" opacity=".22"/>
    {/* ears and face */}
    <ellipse cx="128" cy="113" rx="10" ry="17" fill="#b07e63"/><ellipse cx="242" cy="113" rx="10" ry="17" fill="#8f6350"/>
    <path d="M130 70h110v48q0 34-24 55-15 13-31 13t-31-13q-24-21-24-55z" fill="url(#gSkin)"/>
    <path d="M134 130q4 30 24 45 13 11 27 11t27-11q20-15 24-45-8 20-22 24-10-9-29-9t-29 9q-14-4-22-24z" fill="#2a1d18" opacity=".55"/>
    <path d="M150 101q12-7 26 0M194 101q14-7 26 0" stroke="#2a1d18" strokeWidth="5.5" fill="none" strokeLinecap="round"/>
    <ellipse cx="163" cy="112" rx="5.5" ry="3.6" fill="#1c1412"/><ellipse cx="207" cy="112" rx="5.5" ry="3.6" fill="#1c1412"/>
    <path d="M186 112l-5 27q5 4 11 0" stroke="#7d5242" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M169 158q16 6 32 0" stroke="#6d3f36" strokeWidth="4" fill="none" strokeLinecap="round"/>
    {/* peaked cap */}
    <path d="M126 76q-12-50 25-64 34-13 68 0 37 14 25 64-59-17-118 0z" fill="url(#gCap)"/>
    <path d="M127 68q58-17 116 0l1 17q-59-16-118 0z" fill="#050d1a"/>
    <path d="M128 84q57-18 114 0 3 13-9 17-48-14-96 0-12-4-9-17z" fill="#02060d"/>
    <path d="M140 89q45-12 90 0" stroke="#5b91ff" strokeWidth="2" fill="none" opacity=".7"/>
    <path d="M185 27l16 6v13q-2 13-16 20-14-7-16-20V33z" fill="#dbe4f2" stroke="#8d9bb2" strokeWidth="2"/>
    <path d="M178 46l5 5 10-12" stroke="#0b2545" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
    {/* shoulders and shirt */}
    <path d="M151 190L72 215q-37 14-46 58L4 500h362l-22-227q-9-44-46-58l-79-25q-34 44-68 0z" fill="url(#gShirt)"/>
    <path d="M26 273q9-44 46-58l79-25" stroke="#7fa8ff" strokeWidth="3" fill="none" opacity=".75"/>
    <path d="M76 300q-8 90-6 200M294 300q8 90 6 200" stroke="#06142a" strokeWidth="5" fill="none" opacity=".7"/>
    {/* collar and tie */}
    <path d="M151 186l34 40-30 26-23-55z" fill="#24497c"/><path d="M219 186l-34 40 30 26 23-55z" fill="#173761"/>
    <path d="M175 224h20l-4 16 11 118-17 24-17-24 11-118z" fill="#050b16"/>
    {/* epaulettes */}
    <path d="M70 217l60-21 9 19-61 24z" fill="#050d1a"/><path d="M300 217l-60-21-9 19 61 24z" fill="#050d1a"/>
    <path d="M90 216l8 17M104 211l8 17M280 216l-8 17M266 211l-8 17" stroke="#c9d5ea" strokeWidth="4"/>
    {/* badge, name plate, pockets */}
    <path d="M102 272l24 9v21q-3 20-24 30-21-10-24-30v-21z" fill="#dbe4f2" stroke="#8d9bb2" strokeWidth="2.5"/>
    <circle cx="102" cy="299" r="9" fill="none" stroke="#0b2545" strokeWidth="3"/>
    <rect x="226" y="286" width="82" height="24" rx="4" fill="#050d1a"/>
    <text x="267" y="303" textAnchor="middle" fontSize="13" fontWeight="700" letterSpacing="1.5" fill="#e8eefb" fontFamily="system-ui,sans-serif">SECURITY</text>
    <path d="M70 348h70M230 348h70" stroke="#06142a" strokeWidth="4"/>
    {/* shoulder radio and cable */}
    <rect x="262" y="236" width="30" height="44" rx="6" fill="#121214" stroke="#3a4456" strokeWidth="2"/>
    <rect x="268" y="243" width="18" height="12" rx="2" fill="#3a4456"/><circle cx="277" cy="267" r="4" fill="#5b91ff"/>
    <path d="M284 236v-22" stroke="#121214" strokeWidth="6" strokeLinecap="round"/>
    <path d="M286 280q38 0 38 40t-10 108" stroke="#121214" strokeWidth="4" fill="none"/>
    {/* belt */}
    <rect x="30" y="428" width="310" height="34" fill="#050b16"/><rect x="164" y="426" width="42" height="38" rx="5" fill="none" stroke="#c9d5ea" strokeWidth="5"/>
  </svg>
}
