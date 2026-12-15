
/** planet.X design tokens shared by game shell + future site. */
export const tokens={pink:'#ff2d95',violet:'#a855f7',cyan:'#22d3ee',gold:'#ffc440',bg:'#07030f',
  font:"'Segoe UI',system-ui,sans-serif",radius:4,cut:'polygon(0 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%)'} as const;
export const rarityColor:Record<string,string>={common:'#67e8f9',rare:'#22d3ee',epic:'#a855f7',legendary:'#ffc440'};
