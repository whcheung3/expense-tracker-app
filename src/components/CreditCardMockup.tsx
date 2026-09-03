import React from 'react';
import { View, Text } from 'react-native';
import Svg, { Circle, Rect, Path, Defs, LinearGradient, RadialGradient, Stop, G, Line } from 'react-native-svg';
import { CardMetadata } from '../lib/constants';

interface CreditCardMockupProps {
  card: CardMetadata;
  cardholderName?: string;
  width?: number;
  height?: number;
}

/**
 * Dedicated Apple Wallet American Express Marriott Bonvoy Card Face
 * Exact match to user's close-up Apple Wallet screenshot:
 * - Refined dark capsule/pill ribbon on left
 * - Inset perimeter frame
 * - Removed card number, member since, and copyright
 * - Preserved Marriott Bonvoy branding, blue AMEX box, and cardholder name
 */
function AmexCardFace({
  card,
  ownerName,
  width,
  height,
}: {
  card: CardMetadata;
  ownerName: string;
  width: number;
  height: number;
}) {
  return (
    <View
      className="relative rounded-3xl overflow-hidden justify-between border border-slate-700/60 select-none bg-[#262C37]"
      style={{
        width: '100%',
        maxWidth: width,
        height: height,
      }}
    >
      {/* 100% Vector SVG Layer */}
      <View className="absolute inset-0 pointer-events-none">
        <Svg width="100%" height="100%" viewBox="0 0 430 272">
          <Defs>
            {/* Brushed Titanium Slate Background Gradient */}
            <LinearGradient id="amex_bg_grad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#3B4454" />
              <Stop offset="30%" stopColor="#2D3543" />
              <Stop offset="70%" stopColor="#222834" />
              <Stop offset="100%" stopColor="#181D26" />
            </LinearGradient>

            {/* Brushed Horizontal Sheen */}
            <LinearGradient id="amex_brushed_sheen" x1="0" y1="0.5" x2="1" y2="0.5">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.05" />
              <Stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.12" />
              <Stop offset="65%" stopColor="#FFFFFF" stopOpacity="0.03" />
              <Stop offset="100%" stopColor="#000000" stopOpacity="0.3" />
            </LinearGradient>
          </Defs>

          {/* 1. Base Metal Background Fill */}
          <Rect width="430" height="272" rx="24" fill="url(#amex_bg_grad)" />
          <Rect width="430" height="272" rx="24" fill="url(#amex_brushed_sheen)" />

          {/* 2. Micro Horizontal Brushed Lines */}
          {[...Array(26)].map((_, i) => (
            <Line
              key={`brush_${i}`}
              x1="0"
              y1={i * 10.5 + 4}
              x2="430"
              y2={i * 10.5 + 4}
              stroke="#FFFFFF"
              strokeWidth="0.5"
              opacity="0.04"
            />
          ))}

          {/* 3. Inset Perimeter Rounded Border Line */}
          <Rect
            x="14"
            y="14"
            width="402"
            height="244"
            rx="16"
            stroke="rgba(203, 213, 225, 0.35)"
            strokeWidth="1.2"
            fill="none"
          />

          {/* 4. Matrix Grid of Pill-Dash Patterns across Center Area */}
          {[...Array(14)].map((_, row) => {
            const yPos = 34 + row * 15;
            return (
              <G key={`row_${row}`} opacity="0.22">
                {[...Array(13)].map((_, col) => {
                  const xPos = 76 + col * 18;
                  return (
                    <G key={`pill_${col}`}>
                      <Line
                        x1={xPos}
                        y1={yPos}
                        x2={xPos + 10}
                        y2={yPos}
                        stroke="#CBD5E1"
                        strokeWidth="1.2"
                      />
                      <Circle
                        cx={xPos + 5}
                        cy={yPos}
                        r="1.8"
                        fill="#FFFFFF"
                      />
                    </G>
                  );
                })}
              </G>
            );
          })}
        </Svg>
      </View>

      {/* AMEX Card Face Elements */}
      <View className="flex-1 p-5 pl-20 justify-between z-10">

        {/* ================= TOP RIGHT: MARRIOTT BONVOY LOGO ================= */}
        <View className="items-end pt-1 pr-1">
          <Text className="text-[10px] font-bold tracking-[0.25em] text-slate-200 uppercase mb-0.5">
            MARRIOTT
          </Text>
          <View className="flex-row items-center">
            <Text className="text-2xl font-black tracking-[0.15em] text-white uppercase">
              BONV
            </Text>
            {/* Distinctive 'O' with Orange underline */}
            <View className="items-center mx-[1px]">
              <Text className="text-2xl font-black tracking-[0.15em] text-white uppercase">
                O
              </Text>
              <View className="w-3.5 h-[2.5px] bg-[#FF6B35] -mt-1 rounded-full" />
            </View>
            <Text className="text-2xl font-black tracking-[0.15em] text-white uppercase">
              Y™
            </Text>
          </View>
        </View>

        {/* ================= BOTTOM ROW ================= */}
        <View className="flex-row justify-between items-end pb-1 pr-1">

          {/* Bottom Left: Cardholder Name (Card number removed as requested) */}
          <View className="pl-1">
            <Text className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200">
              {ownerName}
            </Text>
          </View>

          {/* Bottom Right: Official Blue Square AMEX Box (Member Since & Copyright removed) */}
          <View className="w-16 h-11 bg-[#006FCF] rounded-md items-center justify-center p-1 shadow-md border border-blue-400/40">
            <Text className="text-white font-black text-[8px] leading-[9.5px] tracking-wider text-center uppercase">
              AMERICAN{'\n'}EXPRESS
            </Text>
          </View>
        </View>

      </View>

      {/* Vertical 'AMERICAN EXPRESS' Ribbon Text perfectly centered inside the capsule */}
      <View
        className="absolute left-2.5 top-0 bottom-0 w-12 justify-center items-center pointer-events-none z-20"
      >
        <View style={{ transform: [{ rotate: '-90deg' }] }}>
          <Text className="text-[13.5px] font-black text-white tracking-[0.22em] uppercase font-sans whitespace-nowrap drop-shadow-xs">
            AMERICAN EXPRESS
          </Text>
        </View>
      </View>
    </View>
  );
}

/**
 * Standard Digital Card Face (Visa / Mastercard / Interac Debit)
 */
function StandardCardFace({
  card,
  ownerName,
  width,
  height,
}: {
  card: CardMetadata;
  ownerName: string;
  width: number;
  height: number;
}) {
  const theme = card.themeKey || 'chequing';
  const isLight = theme === 'chequing' || theme === 'rbc_ion_plus' || theme === 'blank_white';

  return (
    <View
      className="relative rounded-3xl overflow-hidden justify-between border select-none"
      style={{
        width: '100%',
        maxWidth: width,
        height: height,
        backgroundColor: card.bgGradient ? card.bgGradient[0] : '#1E293B',
        borderColor: isLight ? 'rgba(203, 213, 225, 0.4)' : 'rgba(255, 255, 255, 0.08)',
      }}
    >
      {/* 100% Vector SVG Layer */}
      <View className="absolute inset-0 pointer-events-none">
        <Svg width="100%" height="100%" viewBox="0 0 430 272">
          <Defs>
            {/* Gradients */}
            <LinearGradient id="grad_avion_vi" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#15171C" />
              <Stop offset="50%" stopColor="#0D0E12" />
              <Stop offset="100%" stopColor="#050608" />
            </LinearGradient>

            <LinearGradient id="grad_scotia_passport" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#18181A" />
              <Stop offset="60%" stopColor="#121214" />
              <Stop offset="100%" stopColor="#0A0A0B" />
            </LinearGradient>

            <LinearGradient id="grad_scotia_momentum" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#1C1C20" />
              <Stop offset="100%" stopColor="#0D0D10" />
            </LinearGradient>

            <LinearGradient id="grad_scotiacard_red" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#E51C36" />
              <Stop offset="50%" stopColor="#D9162E" />
              <Stop offset="100%" stopColor="#B30E22" />
            </LinearGradient>

            <LinearGradient id="grad_tangerine_wallet" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#FF6A00" />
              <Stop offset="50%" stopColor="#F55500" />
              <Stop offset="100%" stopColor="#D94000" />
            </LinearGradient>

            {/* Rachel: RBC ION+ Brushed Metallic Platinum-Silver & Pearl Gradients */}
            <LinearGradient id="grad_ion_silver" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#E6EBF0" />
              <Stop offset="30%" stopColor="#D5DCE5" />
              <Stop offset="65%" stopColor="#B4BFCE" />
              <Stop offset="100%" stopColor="#919DAE" />
            </LinearGradient>
            <LinearGradient id="grad_ion_sheen" x1="0" y1="0.2" x2="1" y2="0.8">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.35" />
              <Stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.08" />
              <Stop offset="75%" stopColor="#0F172A" stopOpacity="0.08" />
              <Stop offset="100%" stopColor="#0F172A" stopOpacity="0.22" />
            </LinearGradient>
            <RadialGradient id="grad_ion_pearl_bead" cx="35%" cy="35%" r="65%">
              <Stop offset="0%" stopColor="#60A5FA" />
              <Stop offset="30%" stopColor="#1D4ED8" />
              <Stop offset="75%" stopColor="#0F2960" />
              <Stop offset="100%" stopColor="#071530" />
            </RadialGradient>
            <RadialGradient id="grad_ion_dark_bead" cx="30%" cy="30%" r="70%">
              <Stop offset="0%" stopColor="#475569" />
              <Stop offset="35%" stopColor="#1E293B" />
              <Stop offset="80%" stopColor="#0C1524" />
              <Stop offset="100%" stopColor="#020617" />
            </RadialGradient>

            {/* Rachel: RBC Avion Platinum Dark Charcoal Slate */}
            <LinearGradient id="grad_avion_plat_charcoal" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#40454E" />
              <Stop offset="50%" stopColor="#2F333A" />
              <Stop offset="100%" stopColor="#1F2227" />
            </LinearGradient>

            {/* Rachel: Rogers Red Crimson */}
            <LinearGradient id="grad_rogers_red_crimson" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#C81E1E" />
              <Stop offset="50%" stopColor="#A81818" />
              <Stop offset="100%" stopColor="#7A1010" />
            </LinearGradient>

            {/* Rachel: RBC Royal Bank Debit Blue */}
            <LinearGradient id="grad_rbc_debit_blue" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#0252A8" />
              <Stop offset="50%" stopColor="#013A82" />
              <Stop offset="100%" stopColor="#00245E" />
            </LinearGradient>

            <LinearGradient id="grad_blank" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#FFFFFF" />
              <Stop offset="100%" stopColor="#F1F5F9" />
            </LinearGradient>
          </Defs>

          {/* 1. RBC Avion Visa Infinite (Sam) - Untouched */}
          {theme === 'rbc_avion_vi' && (
            <G>
              <Rect width="430" height="272" rx="24" fill="url(#grad_avion_vi)" />
              <Circle cx="410" cy="10" r="260" stroke="#38BDF8" strokeWidth="1.2" fill="none" opacity="0.45" />
              <Circle cx="410" cy="10" r="210" stroke="#60A5FA" strokeWidth="1.5" fill="none" opacity="0.55" />
              <Circle cx="410" cy="10" r="160" stroke="#93C5FD" strokeWidth="1.2" fill="none" opacity="0.4" />
              <Circle cx="410" cy="10" r="110" stroke="#BFDBFE" strokeWidth="0.8" fill="none" opacity="0.3" />
              <Path d="M 210 0 Q 320 75 430 40" stroke="#38BDF8" strokeWidth="1.8" fill="none" opacity="0.7" />
              <Path d="M 230 0 Q 340 110 430 75" stroke="#60A5FA" strokeWidth="1.2" fill="none" opacity="0.5" />
            </G>
          )}

          {/* 2. Scotiabank Passport Visa Infinite (Sam) - Untouched */}
          {theme === 'scotia_passport_vi' && (
            <G>
              <Rect width="430" height="272" rx="24" fill="url(#grad_scotia_passport)" />
              <Path d="M 0 100 Q 140 200 270 120 T 430 145 L 430 272 L 0 272 Z" fill="#232328" opacity="0.7" />
              <Path d="M 0 150 Q 160 240 310 175 T 430 205 L 430 272 L 0 272 Z" fill="#303036" opacity="0.65" />
              <Path d="M 0 195 Q 180 270 350 220 T 430 245 L 430 272 L 0 272 Z" fill="#404048" opacity="0.4" />
              <Path d="M 240 0 Q 340 110 430 55 L 430 0 Z" fill="#232328" opacity="0.6" />
            </G>
          )}

          {/* 3. Scotiabank Momentum Visa Infinite (Sam) - Untouched */}
          {theme === 'scotia_momentum_vi' && (
            <G>
              <Rect width="430" height="272" rx="24" fill="url(#grad_scotia_momentum)" />
              <Circle cx="370" cy="95" r="160" stroke="#FFFFFF" strokeWidth="1.2" fill="none" opacity="0.18" />
              <Circle cx="370" cy="95" r="115" stroke="#FFFFFF" strokeWidth="1.5" fill="none" opacity="0.28" />
              <Circle cx="370" cy="95" r="70" stroke="#FFFFFF" strokeWidth="1.8" fill="none" opacity="0.38" />
              <Circle cx="370" cy="95" r="30" stroke="#FFFFFF" strokeWidth="1.2" fill="none" opacity="0.48" />
              <Circle cx="60" cy="220" r="50" stroke="#FFFFFF" strokeWidth="1" fill="none" opacity="0.2" />
            </G>
          )}

          {/* 4. ScotiaCard Debit (Sam) */}
          {theme === 'scotiacard_debit' && (
            <G>
              <Rect width="430" height="272" rx="24" fill="url(#grad_scotiacard_red)" />
              {[...Array(9)].map((_, row) => (
                <G key={row} opacity="0.18">
                  {[...Array(12)].map((_, col) => {
                    const cx = (row % 2 === 0 ? 25 : 45) + col * 40;
                    const cy = 25 + row * 28;
                    return (
                      <G key={col}>
                        <Circle cx={cx} cy={cy} r="1.8" fill="#50000B" />
                        <Circle cx={cx - 4} cy={cy} r="1.4" fill="#50000B" />
                        <Circle cx={cx + 4} cy={cy} r="1.4" fill="#50000B" />
                        <Circle cx={cx} cy={cy - 4} r="1.4" fill="#50000B" />
                        <Circle cx={cx} cy={cy + 4} r="1.4" fill="#50000B" />
                      </G>
                    );
                  })}
                </G>
              ))}
            </G>
          )}

          {/* 5. Tangerine Money-Back Mastercard (Sam) */}
          {theme === 'tangerine_mc' && (
            <G>
              <Rect width="430" height="272" rx="24" fill="url(#grad_tangerine_wallet)" />
              <Path
                d="M 0 190 Q 120 70 280 215 T 430 160 L 430 272 L 0 272 Z"
                fill="#FF7A1A"
                opacity="0.5"
              />
              <Path
                d="M 0 250 Q 140 145 320 265 L 0 272 Z"
                fill="#FF9240"
                opacity="0.4"
              />
              <Circle cx="80" cy="240" r="180" fill="#E64500" opacity="0.2" />
              <Circle cx="360" cy="30" r="160" fill="#FFA34D" opacity="0.18" />
            </G>
          )}          {/* 6. Rachel: RBC ION+ Visa (Brushed Metallic Platinum-Silver + Radiating Blue Pearl Beaded Arcs) */}
          {theme === 'rbc_ion_plus' && (
            <G>
              {/* Base Metallic Platinum-Silver Background & Sheen */}
              <Rect width="430" height="272" rx="24" fill="url(#grad_ion_silver)" />
              <Rect width="430" height="272" rx="24" fill="url(#grad_ion_sheen)" />

              {/* Micro-Brushed Horizontal Grain */}
              {[...Array(26)].map((_, i) => (
                <Line
                  key={`ion_brush_${i}`}
                  x1="0"
                  y1={i * 10.5 + 3}
                  x2="430"
                  y2={i * 10.5 + 3}
                  stroke="#FFFFFF"
                  strokeWidth="0.5"
                  opacity={i % 3 === 0 ? 0.22 : i % 2 === 0 ? 0.12 : 0.05}
                />
              ))}

              {/* Underlying Concentric Orbit/Trajectory Arc Lines for the Circle Ball Pattern */}
              {[370, 325, 280, 235, 190, 145, 105, 70].map((r, idx) => (
                <Circle
                  key={`ion_arc_line_${idx}`}
                  cx="405"
                  cy="295"
                  r={r}
                  stroke={idx === 3 ? '#3B82F6' : '#94A3B8'}
                  strokeWidth={idx === 3 ? '1.2' : '0.75'}
                  fill="none"
                  opacity={idx === 3 ? '0.45' : '0.25'}
                />
              ))}

              {/* Concentric Radiating Bead Arcs (Circle Ball-Shaped Pattern Lines) */}
              {/* Arc 1: Outermost fine ball track (R=370) */}
              {[...Array(32)].map((_, i) => {
                const angle = (i * 3.0 + 102) * (Math.PI / 180);
                const r = 370;
                const cx = 405 - r * Math.cos(angle);
                const cy = 295 - r * Math.sin(angle);
                return <Circle key={`dot_arc1_${i}`} cx={cx} cy={cy} r="1.4" fill="#64748B" opacity="0.45" />;
              })}

              {/* Arc 2: Fine slate ball track (R=325) */}
              {[...Array(28)].map((_, i) => {
                const angle = (i * 3.3 + 105) * (Math.PI / 180);
                const r = 325;
                const cx = 405 - r * Math.cos(angle);
                const cy = 295 - r * Math.sin(angle);
                return <Circle key={`dot_arc2_${i}`} cx={cx} cy={cy} r="1.7" fill="#475569" opacity="0.6" />;
              })}

              {/* Arc 3: Mid steel-blue ball track (R=280) */}
              {[...Array(26)].map((_, i) => {
                const angle = (i * 3.6 + 107) * (Math.PI / 180);
                const r = 280;
                const cx = 405 - r * Math.cos(angle);
                const cy = 295 - r * Math.sin(angle);
                const dotR = 1.8 + (i > 8 && i < 18 ? 0.9 : 0);
                return (
                  <G key={`dot_arc3_${i}`}>
                    <Circle cx={cx} cy={cy} r={dotR} fill="url(#grad_ion_pearl_bead)" opacity="0.75" />
                    {dotR >= 2.4 && (
                      <Circle cx={cx - dotR * 0.25} cy={cy - dotR * 0.25} r={dotR * 0.25} fill="#FFFFFF" opacity="0.6" />
                    )}
                  </G>
                );
              })}

              {/* Arc 4: HERO PROMINENT 3D GLOSSY PEARL BALL TRACK (R=235) */}
              {[...Array(26)].map((_, i) => {
                const angle = (i * 4.0 + 108) * (Math.PI / 180);
                const r = 235;
                const cx = 405 - r * Math.cos(angle);
                const cy = 295 - r * Math.sin(angle);
                const progress = 1 - Math.abs(i - 13) / 13;
                const dotR = 2.4 + progress * 2.8; // 2.4px at ends -> 5.2px in center
                const isHeroCenter = i >= 11 && i <= 15;

                return (
                  <G key={`dot_hero_${i}`}>
                    {/* Shadow underneath */}
                    <Circle
                      cx={cx}
                      cy={cy + 0.8}
                      r={dotR}
                      fill="#0F172A"
                      opacity="0.35"
                    />
                    {/* 3D Pearl Sphere Bead */}
                    <Circle
                      cx={cx}
                      cy={cy}
                      r={dotR}
                      fill={isHeroCenter ? 'url(#grad_ion_dark_bead)' : 'url(#grad_ion_pearl_bead)'}
                    />
                    {/* Specular Glint Highlight */}
                    {dotR >= 3.0 && (
                      <Circle
                        cx={cx - dotR * 0.28}
                        cy={cy - dotR * 0.28}
                        r={dotR * 0.32}
                        fill="#FFFFFF"
                        opacity="0.8"
                      />
                    )}
                  </G>
                );
              })}

              {/* Arc 5: Secondary Blue/Cobalt ball track (R=190) */}
              {[...Array(22)].map((_, i) => {
                const angle = (i * 4.4 + 112) * (Math.PI / 180);
                const r = 190;
                const cx = 405 - r * Math.cos(angle);
                const cy = 295 - r * Math.sin(angle);
                const progress = 1 - Math.abs(i - 11) / 11;
                const dotR = 2.0 + progress * 1.8;
                return (
                  <G key={`dot_arc5_${i}`}>
                    <Circle cx={cx} cy={cy} r={dotR} fill="url(#grad_ion_pearl_bead)" opacity="0.9" />
                    {dotR >= 2.6 && (
                      <Circle cx={cx - dotR * 0.25} cy={cy - dotR * 0.25} r={dotR * 0.25} fill="#FFFFFF" opacity="0.7" />
                    )}
                  </G>
                );
              })}

              {/* Arc 6: Inner steel slate ball track (R=145) */}
              {[...Array(18)].map((_, i) => {
                const angle = (i * 5.0 + 115) * (Math.PI / 180);
                const r = 145;
                const cx = 405 - r * Math.cos(angle);
                const cy = 295 - r * Math.sin(angle);
                const dotR = 2.0 + (i % 2 === 0 ? 0.5 : 0);
                return (
                  <G key={`dot_arc6_${i}`}>
                    <Circle cx={cx} cy={cy} r={dotR} fill="#1E3A8A" opacity="0.75" />
                    <Circle cx={cx - dotR * 0.25} cy={cy - dotR * 0.25} r={dotR * 0.25} fill="#93C5FD" opacity="0.6" />
                  </G>
                );
              })}

              {/* Arc 7: Inner ball track (R=105) */}
              {[...Array(15)].map((_, i) => {
                const angle = (i * 5.6 + 118) * (Math.PI / 180);
                const r = 105;
                const cx = 405 - r * Math.cos(angle);
                const cy = 295 - r * Math.sin(angle);
                return <Circle key={`dot_arc7_${i}`} cx={cx} cy={cy} r="1.6" fill="#334155" opacity="0.6" />;
              })}

              {/* Arc 8: Innermost delicate ball track (R=70) */}
              {[...Array(11)].map((_, i) => {
                const angle = (i * 6.5 + 122) * (Math.PI / 180);
                const r = 70;
                const cx = 405 - r * Math.cos(angle);
                const cy = 295 - r * Math.sin(angle);
                return <Circle key={`dot_arc8_${i}`} cx={cx} cy={cy} r="1.3" fill="#475569" opacity="0.5" />;
              })}
            </G>
          )}

          {/* 7. Rachel: RBC Avion Visa Platinum (Dark Charcoal Slate + Elliptical Orbit Arcs) */}
          {theme === 'rbc_avion_plat' && (
            <G>
              <Rect width="430" height="272" rx="24" fill="url(#grad_avion_plat_charcoal)" />
              {/* Fine overlapping elliptical orbit arcs in purple/indigo/silver on top right */}
              <Path d="M 250 0 Q 320 180 430 140" stroke="#818CF8" strokeWidth="1.4" fill="none" opacity="0.75" />
              <Path d="M 270 0 Q 340 220 430 170" stroke="#4F46E5" strokeWidth="1.8" fill="none" opacity="0.85" />
              <Path d="M 295 0 Q 360 250 430 200" stroke="#6366F1" strokeWidth="1.5" fill="none" opacity="0.7" />
              <Path d="M 320 0 Q 380 270 430 230" stroke="#94A3B8" strokeWidth="1.2" fill="none" opacity="0.6" />
              <Path d="M 230 0 Q 300 140 430 100" stroke="#38BDF8" strokeWidth="1.0" fill="none" opacity="0.5" />
              <Path d="M 350 0 Q 400 240 430 255" stroke="#A5B4FC" strokeWidth="0.8" fill="none" opacity="0.4" />
            </G>
          )}

          {/* 8. Rachel: CIBC Costco Mastercard (Carbon Diamond Woven Pattern + Gold Contact) */}
          {theme === 'cibc_costco' && (
            <G>
              <Rect width="430" height="272" rx="24" fill="#14181F" />
              {/* Isometric 3D diamond carbon weave pattern across the whole card */}
              {[...Array(14)].map((_, row) => (
                <G key={`cibc_row_${row}`} opacity="0.16">
                  {[...Array(22)].map((_, col) => {
                    const x = col * 20 + (row % 2 === 0 ? 0 : 10);
                    const y = row * 20;
                    return (
                      <Path
                        key={`cibc_diamond_${col}`}
                        d={`M ${x} ${y + 10} L ${x + 10} ${y} L ${x + 20} ${y + 10} L ${x + 10} ${y + 20} Z`}
                        fill="#FFFFFF"
                      />
                    );
                  })}
                </G>
              ))}
              {/* Right edge gold smartcard contact bars */}
              <Rect x="418" y="75" width="12" height="15" fill="#D97706" rx="2" opacity="0.9" />
              <Rect x="418" y="95" width="12" height="15" fill="#F59E0B" rx="2" opacity="0.9" />
              <Rect x="418" y="115" width="12" height="15" fill="#D97706" rx="2" opacity="0.9" />
            </G>
          )}

          {/* 9. Rachel: Rogers Red World Elite (Crimson Gradient + Concentric Spiral Swirl Emblem) */}
          {theme === 'rogers_red_mc' && (
            <G>
              <Rect width="430" height="272" rx="24" fill="url(#grad_rogers_red_crimson)" />
              {/* Subtle dark curve shadows */}
              <Path d="M 0 160 Q 150 240 320 272 L 0 272 Z" fill="#6B0D0D" opacity="0.4" />
              <Path d="M 0 80 Q 200 180 430 220 L 430 272 L 0 272 Z" fill="#500909" opacity="0.25" />

              {/* Center Iconic Rogers Concentric Spiral Swirl Emblem */}
              <G transform="translate(215, 136)" opacity="0.85">
                {[...Array(12)].map((_, i) => {
                  const scale = 0.5 + i * 0.045;
                  const rot = i * 28;
                  return (
                    <Path
                      key={`rogers_spiral_${i}`}
                      d="M -32 -20 C -10 -45 25 -40 40 -15 C 50 10 35 40 10 45 C -15 50 -40 30 -42 0"
                      stroke="#FFFFFF"
                      strokeWidth="1.1"
                      fill="none"
                      opacity={0.35 + (i % 3) * 0.15}
                      transform={`scale(${scale}) rotate(${rot})`}
                    />
                  );
                })}
                <Circle cx="0" cy="0" r="12" stroke="#FFFFFF" strokeWidth="1.2" fill="none" opacity="0.5" />
              </G>
            </G>
          )}

          {/* 10. Rachel: RBC Royal Bank Debit Card (Ocean Blue + Sweeping Cyan Ribbons) */}
          {theme === 'rbc_debit' && (
            <G>
              <Rect width="430" height="272" rx="24" fill="url(#grad_rbc_debit_blue)" />
              {/* Dynamic sweeping cyan and royal blue ribbons flowing from top-left */}
              <Path d="M 0 60 Q 160 80 430 0 L 430 45 Q 180 130 0 100 Z" fill="#0284C7" opacity="0.45" />
              <Path d="M 0 85 Q 190 140 430 35 L 430 90 Q 200 190 0 140 Z" fill="#38BDF8" opacity="0.35" />
              <Path d="M 0 120 Q 210 200 430 80 L 430 140 Q 210 250 0 195 Z" fill="#0369A1" opacity="0.4" />
              <Path d="M 0 180 Q 240 280 430 160 L 430 272 L 0 272 Z" fill="#001F4D" opacity="0.35" />
            </G>
          )}

          {/* 11. Chequing / Blank White Card */}
          {(theme === 'chequing' || theme === 'blank_white') && (
            <G>
              <Rect width="430" height="272" rx="24" fill="url(#grad_blank)" />
              <Rect x="12" y="12" width="406" height="248" rx="18" stroke="#E2E8F0" strokeWidth="1.5" fill="none" />
            </G>
          )}
        </Svg>
      </View>

      {/* Card Content Elements */}
      <View className="p-6 justify-between flex-1 z-10">

        {/* ================= TOP ROW ================= */}
        <View className="flex-row justify-between items-start">

          {/* Top Left Branding */}
          <View>
            {/* 1. RBC Avion VI (Sam) - Untouched */}
            {theme === 'rbc_avion_vi' && (
              <View className="flex-row items-start gap-2.5">
                <View className="w-9 h-10 rounded-md bg-[#0038A8] items-center justify-center border border-amber-300/40 shadow-xs">
                  <Text className="text-amber-400 font-black text-xs">RBC</Text>
                </View>
                <View>
                  <Text className="text-xl font-black tracking-tight text-white leading-none">
                    AVION®
                  </Text>
                  <Text className="text-[10px] text-white/90 font-medium tracking-tight mt-1">
                    RBC Avion Visa Infinite
                  </Text>
                  <Text className="text-[9px] text-white/70 font-medium tracking-tight -mt-0.5">
                    Avion Visa Infinite RBC
                  </Text>
                </View>
              </View>
            )}

            {/* 2. Scotiabank Passport VI (Sam) */}
            {theme === 'scotia_passport_vi' && (
              <View>
                <Text className="text-xl font-black tracking-tight text-white leading-none">
                  Scotiabank®
                </Text>
                <Text className="text-[11px] font-bold text-slate-300 tracking-[0.25em] uppercase mt-1">
                  PASSPORT
                </Text>
              </View>
            )}

            {/* 3. Scotiabank Momentum VI (Sam) */}
            {theme === 'scotia_momentum_vi' && (
              <View>
                <Text className="text-xl font-black tracking-tight text-white leading-none">
                  Scotiabank®
                </Text>
                <Text className="text-xs font-semibold text-slate-300 tracking-wider lowercase mt-0.5">
                  momentum
                </Text>
              </View>
            )}

            {/* 4. ScotiaCard Debit (Sam) */}
            {theme === 'scotiacard_debit' && (
              <View>
                <Text className="text-2xl font-black tracking-tight text-white leading-none">
                  Scotiabank®
                </Text>
                <Text className="text-sm font-semibold text-white/95 mt-1 tracking-tight">
                  ScotiaCard
                </Text>
              </View>
            )}

            {/* 5. Tangerine Money-Back (Sam) */}
            {theme === 'tangerine_mc' && (
              <View>
                <View className="flex-row items-center gap-1">
                  <Text className="text-2xl font-black text-white tracking-tight">
                    Tangerine
                  </Text>
                  <Text className="text-white text-xl font-black -mt-0.5">▶</Text>
                </View>
                <Text className="text-[11px] text-white/90 font-medium -mt-0.5 tracking-wide">
                  Forward Banking
                </Text>
              </View>
            )}

            {/* 6. Rachel: RBC ION+ (RBC Shield + ION+ Typography aligned with card photo) */}
            {theme === 'rbc_ion_plus' && (
              <View className="flex-row items-start gap-2.5">
                <View className="w-9 h-10 rounded-md bg-[#0038A8] items-center justify-center border border-amber-300/50 shadow-xs">
                  <Text className="text-amber-400 font-black text-xs">RBC</Text>
                </View>
                <View>
                  <View className="flex-row items-baseline">
                    <Text
                      className="text-2xl font-black tracking-tight text-white leading-none drop-shadow-xs"
                      style={{ fontFamily: 'Georgia, serif' }}
                    >
                      ION
                    </Text>
                    <Text className="text-2xl font-black text-white leading-none ml-0.5">
                      +™
                    </Text>
                  </View>
                  <Text className="text-[10px] text-slate-700 font-bold tracking-tight mt-1">
                    RBC ION+ Visa
                  </Text>
                  <Text className="text-[9px] text-slate-500 font-medium tracking-tight -mt-0.5">
                    Avion Rewards Card
                  </Text>
                </View>
              </View>
            )}

            {/* 7. Rachel: RBC Avion Visa Platinum (Aligned with Sam's Avion typography) */}
            {theme === 'rbc_avion_plat' && (
              <View className="flex-row items-start gap-2.5">
                <View className="w-9 h-10 rounded-md bg-[#0038A8] items-center justify-center border border-amber-300/40 shadow-xs">
                  <Text className="text-amber-400 font-black text-xs">RBC</Text>
                </View>
                <View>
                  <Text className="text-xl font-black tracking-tight text-white leading-none">
                    AVION®
                  </Text>
                  <Text className="text-[10px] text-slate-300 font-medium tracking-tight mt-1">
                    RBC Avion Visa Platinum
                  </Text>
                  <Text className="text-[9px] text-slate-400 font-medium tracking-tight -mt-0.5">
                    Avion Visa Platinum RBC
                  </Text>
                </View>
              </View>
            )}

            {/* 8. Rachel: CIBC Costco (Aligned with Sam's style) */}
            {theme === 'cibc_costco' && (
              <View>
                <View className="flex-row items-center gap-1.5">
                  <Text className="text-xl font-black text-white tracking-tight leading-none">
                    CIBC
                  </Text>
                  <Text className="text-white text-lg font-black -mt-0.5">◆</Text>
                </View>
                <Text className="text-[10px] text-slate-300 font-medium tracking-tight mt-1">
                  Costco Mastercard
                </Text>
                <Text className="text-[9px] text-slate-400 font-medium tracking-tight -mt-0.5">
                  CIBC Bank Canada
                </Text>
              </View>
            )}

            {/* 9. Rachel: Rogers Red Mastercard (Normal Mastercard, not World Elite) */}
            {theme === 'rogers_red_mc' && (
              <View>
                <Text className="text-xl font-black text-white tracking-tight leading-none">
                  ROGERS
                </Text>
                <Text className="text-[10px] text-red-200 font-medium tracking-tight mt-1">
                  Rogers Red Mastercard
                </Text>
                <Text className="text-[9px] text-red-300/80 font-medium tracking-tight -mt-0.5">
                  Rogers Bank Mastercard
                </Text>
              </View>
            )}

            {/* 10. Rachel: RBC Royal Bank Debit Card (Ocean Blue, aligned with Sam's style) */}
            {theme === 'rbc_debit' && (
              <View className="flex-row items-start gap-2.5">
                <View className="w-9 h-10 rounded-md bg-[#0038A8] items-center justify-center border border-amber-300/40 shadow-xs">
                  <Text className="text-amber-400 font-black text-xs">RBC</Text>
                </View>
                <View>
                  <Text className="text-xl font-black tracking-tight text-white leading-none">
                    RBC Royal Bank
                  </Text>
                  <Text className="text-[10px] text-blue-200 font-medium tracking-tight mt-1">
                    Debit Account
                  </Text>
                  <Text className="text-[9px] text-blue-300/80 font-medium tracking-tight -mt-0.5">
                    Royal Bank of Canada
                  </Text>
                </View>
              </View>
            )}

            {/* 11. Chequing / Blank White */}
            {(theme === 'chequing' || theme === 'blank_white') && (
              <View>
                <Text className="text-sm font-bold text-slate-800">
                  {card.cardName || 'Card'}
                </Text>
                <Text className="text-[10px] text-slate-400 font-medium capitalize">
                  {card.bankName || card.cardType || 'Credit'}
                </Text>
              </View>
            )}
          </View>

          {/* Top Right Branding / Emblems */}
          <View>
            {(theme === 'scotia_passport_vi' || theme === 'scotiacard_debit') && (
              <View className="flex-row items-center gap-1">
                <Text className="text-xl font-black text-white tracking-tight">Scene</Text>
                <Text className="text-white text-xl font-black -mt-1">⁘</Text>
              </View>
            )}

            {theme === 'scotia_momentum_vi' && (
              <View className="w-7 h-7 rounded-md bg-[#ED1B2D] items-center justify-center shadow-xs">
                <Text className="text-white font-black text-xs">S</Text>
              </View>
            )}

            {theme === 'tangerine_mc' && (
              <View className="items-center">
                <View className="flex-row items-center mb-0.5">
                  <View className="w-8 h-8 rounded-full bg-[#EB001B] opacity-95 -mr-3 shadow-xs" />
                  <View className="w-8 h-8 rounded-full bg-[#F79E1B] opacity-95 shadow-xs" />
                </View>
                <Text className="text-[10px] font-bold text-white lowercase tracking-tight">
                  money-back
                </Text>
              </View>
            )}

            {/* Rachel: ION+ Top Right Avion Rewards in grey with divider line */}
            {theme === 'rbc_ion_plus' && (
              <View className="items-end">
                <Text
                  className="text-base font-bold text-slate-700 tracking-wider leading-none"
                  style={{ fontFamily: 'Georgia, serif' }}
                >
                  Avion
                </Text>
                <View className="w-12 h-[1px] bg-slate-400/80 my-0.5" />
                <Text className="text-[8px] font-bold text-slate-600 tracking-[0.2em] uppercase leading-none">
                  REWARDS™
                </Text>
              </View>
            )}

            {/* Rachel: RBC Royal Bank Debit Large Shield Logo on Top Right */}
            {theme === 'rbc_debit' && (
              <View className="w-11 h-12 rounded-lg bg-[#0038A8] items-center justify-center border border-amber-300/50 shadow-md">
                <Text className="text-amber-400 font-black text-xs leading-none">RBC</Text>
                <Text className="text-[7px] font-bold text-white/90 leading-none mt-0.5">®</Text>
              </View>
            )}

            {theme === 'chequing' && (
              <View className="px-2 py-0.5 rounded-full bg-stone-100 border border-stone-200">
                <Text className="text-[9px] font-bold text-slate-600 uppercase">Interac</Text>
              </View>
            )}
          </View>
        </View>

        {/* ================= BOTTOM ROW ================= */}
        <View className="flex-row justify-between items-end">

          {/* Bottom Left: Privacy Masked Digits & Cardholder Name */}
          <View>
            <Text className={`text-xs font-mono font-medium tracking-widest mb-0.5 ${isLight ? 'text-slate-600' : 'text-slate-200'}`}>
              •••• •••• •••• ••••
            </Text>
            <Text className={`text-xs font-bold uppercase tracking-wider font-mono ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {ownerName}
            </Text>
          </View>

          {/* Bottom Right: Payment Network Logos */}
          <View className="items-end">

            {/* ScotiaCard Interac Official White Badge */}
            {theme === 'scotiacard_debit' && (
              <View className="w-14 h-9 bg-white rounded-xl items-center justify-center p-1 shadow-sm">
                <Text className="text-[#E31837] font-black text-[13px] tracking-tight leading-none">
                  Interac
                </Text>
                <View className="w-2.5 h-0.5 bg-[#E31837] mt-0.5 rounded-full" />
              </View>
            )}

            {/* RBC Royal Bank Debit Interac */}
            {theme === 'rbc_debit' && (
              <View className="w-14 h-9 bg-white/95 rounded-xl items-center justify-center p-1 shadow-sm">
                <Text className="text-[#0051A5] font-black text-[13px] tracking-tight leading-none">
                  Debit
                </Text>
                <View className="w-2.5 h-0.5 bg-[#0051A5] mt-0.5 rounded-full" />
              </View>
            )}

            {/* VISA / VISA Infinite / VISA Platinum */}
            {(theme === 'rbc_avion_vi' || theme === 'scotia_passport_vi' || theme === 'scotia_momentum_vi' || theme === 'rbc_ion_plus' || theme === 'rbc_avion_plat' || (card.network === 'visa' && theme !== 'scotiacard_debit' && theme !== 'rbc_debit')) && (
              <View className="items-end">
                <Text
                  className={`font-black text-2xl italic tracking-wider leading-none ${
                    theme === 'rbc_ion_plus' ? 'text-slate-800' : 'text-white'
                  }`}
                  style={{ fontFamily: 'System' }}
                >
                  VISA
                </Text>
                {theme === 'rbc_avion_plat' ? (
                  <Text className="text-[9px] font-semibold text-slate-300 tracking-tight">
                    Platinum
                  </Text>
                ) : theme === 'rbc_ion_plus' ? null : (
                  <Text className="text-[9px] font-semibold text-slate-300 tracking-tight uppercase">
                    Infinite
                  </Text>
                )}
              </View>
            )}

            {/* Costco & Rogers Mastercard circles */}
            {(theme.includes('costco') || theme.includes('rogers') || theme.includes('mastercard')) && (
              <View className="flex-row items-center">
                <View className="w-7 h-7 rounded-full bg-[#EB001B] opacity-95 -mr-2.5 shadow-xs" />
                <View className="w-7 h-7 rounded-full bg-[#F79E1B] opacity-95 shadow-xs" />
              </View>
            )}
          </View>
        </View>

      </View>
    </View>
  );
}

/**
 * Dedicated Canadian Cash / Banknote Reserve Card Face
 * - Emerald Green & Slate Banknote gradient
 * - Concentric guilloche banknote rosette with prominent glowing $ symbol in center
 * - "CASH" and "CANADIAN CURRENCY (CAD)" branding
 */
function CashCardFace({
  card,
  ownerName,
  width,
  height,
}: {
  card: CardMetadata;
  ownerName: string;
  width: number;
  height: number;
}) {
  return (
    <View
      className="relative rounded-3xl overflow-hidden justify-between border border-emerald-500/30 select-none bg-[#032018]"
      style={{
        width: '100%',
        maxWidth: width,
        height: height,
      }}
    >
      {/* 100% Vector SVG Layer */}
      <View className="absolute inset-0 pointer-events-none">
        <Svg width="100%" height="100%" viewBox="0 0 430 272">
          <Defs>
            {/* Deep Banknote Emerald Gradient */}
            <LinearGradient id="cash_bg_grad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#064E3B" />
              <Stop offset="40%" stopColor="#022C22" />
              <Stop offset="80%" stopColor="#041E18" />
              <Stop offset="100%" stopColor="#0A1815" />
            </LinearGradient>
          </Defs>

          {/* Background */}
          <Rect width="430" height="272" rx="28" fill="url(#cash_bg_grad)" />

          {/* Micro Geometric Banknote Frame Border */}
          <Rect
            x="12"
            y="12"
            width="406"
            height="248"
            rx="20"
            fill="none"
            stroke="#10B981"
            strokeWidth="1"
            strokeOpacity="0.25"
            strokeDasharray="4 3"
          />

          {/* Banknote Geometric Wave Lines */}
          <Path
            d="M -20,80 Q 100,20 215,80 T 450,80"
            fill="none"
            stroke="#34D399"
            strokeWidth="1.2"
            strokeOpacity="0.12"
          />
          <Path
            d="M -20,192 Q 100,132 215,192 T 450,192"
            fill="none"
            stroke="#34D399"
            strokeWidth="1.2"
            strokeOpacity="0.12"
          />

          {/* Center Rosette Security Seal */}
          <G transform="translate(215, 136)">
            {/* Concentric Guilloche Rings */}
            <Circle r="54" fill="none" stroke="#10B981" strokeWidth="1" strokeOpacity="0.2" strokeDasharray="3 3" />
            <Circle r="46" fill="none" stroke="#34D399" strokeWidth="1.5" strokeOpacity="0.3" />
            <Circle r="40" fill="#022C22" stroke="#10B981" strokeWidth="1.5" strokeOpacity="0.4" />
            <Circle r="34" fill="none" stroke="#6EE7B7" strokeWidth="0.8" strokeOpacity="0.25" strokeDasharray="2 2" />

            {/* Geometric rays */}
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
              <Line
                key={deg}
                x1="35"
                y1="0"
                x2="45"
                y2="0"
                stroke="#10B981"
                strokeWidth="1"
                strokeOpacity="0.3"
                transform={`rotate(${deg})`}
              />
            ))}
          </G>
        </Svg>
      </View>

      {/* Top Header Row */}
      <View className="flex-row items-center justify-between px-7 pt-6 z-10">
        <View>
          <Text className="text-xl font-black tracking-wider text-white">
            CASH
          </Text>
          <Text className="text-[10px] font-bold text-emerald-300 tracking-wider uppercase mt-0.5">
            Canadian Currency • CAD
          </Text>
        </View>
      </View>

      {/* Center Dollar Sign */}
      <View className="absolute inset-0 items-center justify-center pointer-events-none">
        <Text
          className="font-black text-emerald-400 select-none"
          style={{
            fontSize: 52,
            textShadowColor: 'rgba(52, 211, 153, 0.4)',
            textShadowOffset: { width: 0, height: 2 },
            textShadowRadius: 10,
          }}
        >
          $
        </Text>
      </View>

      {/* Bottom Footer Row */}
      <View className="flex-row items-end justify-between px-7 pb-6 z-10">
        <View>
          <Text className="text-[9px] font-bold text-emerald-400/80 tracking-widest uppercase">
            HOLDER
          </Text>
          <Text className="text-xs font-black text-white tracking-widest mt-0.5">
            {ownerName}
          </Text>
        </View>

        <View className="items-end">
          <Text className="text-[11px] font-black text-emerald-300 tracking-wider">
            CAD $
          </Text>
        </View>
      </View>
    </View>
  );
}

function CreditCardMockupComponent({
  card,
  cardholderName,
  width = 430,
  height = 272,
}: CreditCardMockupProps) {
  const rawName = (cardholderName || card.owner || 'SAM').trim();
  const ownerName = (rawName.toUpperCase() === 'RA' ? 'RACHEL' : rawName).toUpperCase();
  const theme = card.themeKey || 'chequing';
  const isCash = theme === 'blank_white' || card.cardName?.toLowerCase().includes('cash') || card.cardType?.toLowerCase() === 'cash';

  if (isCash) {
    return (
      <CashCardFace
        card={card}
        ownerName={ownerName}
        width={width}
        height={height}
      />
    );
  }

  if (theme === 'amex_marriott') {
    return (
      <AmexCardFace
        card={card}
        ownerName={ownerName}
        width={width}
        height={height}
      />
    );
  }

  return (
    <StandardCardFace
      card={card}
      ownerName={ownerName}
      width={width}
      height={height}
    />
  );
}

export const CreditCardMockup = React.memo(CreditCardMockupComponent);
