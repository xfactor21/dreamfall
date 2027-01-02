export interface WorldThemePalette {background:string;fog:string;gridPrimary:string;gridSecondary:string;ground:string;ambient:string;ambientIntensity:number;keyLight:string;keyIntensity:number}
const palettes:Record<string,WorldThemePalette>={
 'Dreamfall / Wonderland':{background:'#0b0b14',fog:'#0b0b14',gridPrimary:'#703e88',gridSecondary:'#28243a',ground:'#11111d',ambient:'#b9c9ff',ambientIntensity:2,keyLight:'#ffd8ef',keyIntensity:3},
 'Dark Fantasy':{background:'#09070e',fog:'#09070e',gridPrimary:'#8b3b67',gridSecondary:'#2d1829',ground:'#151018',ambient:'#c4a9c7',ambientIntensity:1.6,keyLight:'#e9a5c9',keyIntensity:2.4},
 'Sci-Fi':{background:'#06111b',fog:'#06111b',gridPrimary:'#1c9ec4',gridSecondary:'#183143',ground:'#091b27',ambient:'#a6dcff',ambientIntensity:2.1,keyLight:'#6ce8ff',keyIntensity:3.2},
 'Industrial':{background:'#111216',fog:'#111216',gridPrimary:'#ba7a43',gridSecondary:'#3a2b22',ground:'#1b1a1a',ambient:'#d2c2a8',ambientIntensity:1.7,keyLight:'#ffd09a',keyIntensity:2.7},
 'Post-Apocalyptic':{background:'#17120e',fog:'#17120e',gridPrimary:'#c18b4b',gridSecondary:'#4a3523',ground:'#211a14',ambient:'#d4b28a',ambientIntensity:1.5,keyLight:'#ffbf73',keyIntensity:2.2},
 'Nature':{background:'#081610',fog:'#081610',gridPrimary:'#65a878',gridSecondary:'#1b3928',ground:'#0d2117',ambient:'#b9e6c5',ambientIntensity:2.1,keyLight:'#d3ffd8',keyIntensity:2.6}
};
export const worldThemeNames=Object.keys(palettes);
export function getWorldTheme(theme:string):WorldThemePalette{return palettes[theme]??palettes['Dreamfall / Wonderland']}
