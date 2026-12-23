import subprocess, math, wave, struct, os
W=os.path.expanduser('~/workspace'); OUT=f'{W}/game-concept/dreamfall/trailer-dec21'
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
scenes=[
 (f'{W}/imagine_media/media-generation-vertical-9-16-cinematic-game-t-0-c64ad332-6617-45c1-be69-4874ba5ab279.webp',6,'WHEN DREAMS BREAK','THEY FIGHT BACK'),
 (f'{W}/game-concept/dreamfall/docs/screenshots-0.15.5/red-queen-arena.png',5,'THE RED QUEEN','TOOK ALICE'),
 (f'{W}/game-concept/dreamfall/docs/screenshots-0.15.4/alice-b-cage.png',5,'FIGHT THROUGH','WONDERLAND'),
 (f'{W}/game-concept/dreamfall/docs/screenshots-0.15.2/card-knight.png',4,'CARD KNIGHTS','GUARD THE COURT'),
 (f'{W}/game-concept/dreamfall/docs/screenshots-0.15.2/teapot-brute.png',4,'AND THE TEAPOTS','ARE BRUTES NOW'),
 (f'{W}/imagine_media/media-generation-vertical-9-16-cinematic-game-t-0-8358f7c0-aeb7-42a6-9551-81eb4ccaf79a.webp',6,'EVERY WORLD','IS A CAMPAIGN'),
 (f'{W}/imagine_media/media-generation-vertical-9-16-cinematic-game-t-0-89db6ef7-e43c-43c5-8960-cdbc3b1a4d7d.webp',7,'COMPLETE IT. IT REFORMS.','BATTLE ROYALE UNLOCKED'),
 (f'{W}/imagine_media/media-generation-dreamfall-limited-time-avatars-0-0ac45bc1-237b-4b2e-9fe6-2f6c687bda03.webp',6,'SIGNATURE WEAPONS','SKINS + LIMITED AVATARS'),
 (f'{W}/imagine_media/media-generation-redesign-this-vertical-9-16-dr-0-cfc786db-a80a-4269-b535-62c8fad480f7.webp',10,'DREAMFALL','dreamfall.planet-x.co'),
]
# music synth 53s
sr=44100; dur=sum(s[1] for s in scenes)
with wave.open(f'{OUT}/music.wav','wb') as wf:
 wf.setnchannels(2); wf.setsampwidth(2); wf.setframerate(sr)
 notes=[110,130.81,164.81,196,220,261.63,329.63,392]
 for i in range(sr*dur):
  t=i/sr; beat=math.exp(-((t%0.5))*18)*math.sin(2*math.pi*55*t)*0.5
  arp=math.sin(2*math.pi*notes[int(t*2)%len(notes)]*2*t)*0.08*math.exp(-((t%0.5))*4)
  pad=sum(math.sin(2*math.pi*f*t) for f in (220,261.63,329.63))*0.04
  env=min(1,t/2,(dur-t)/3); v=max(-0.9,min(0.9,(beat+arp+pad)*env))
  wf.writeframes(struct.pack('<hh',int(v*32767),int(v*32767)))
inputs=[]; filters=[]
for i,(img,d,l1,l2) in enumerate(scenes):
 inputs+=['-i',img]
 zoom='1+0.12*on/%d'%(d*24) if i%2==0 else '1.12-0.12*on/%d'%(d*24)
 filters.append(f"[{i}:v]scale=1200:2134:force_original_aspect_ratio=increase,crop=1200:2134,zoompan=z='{zoom}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={d*24}:s=1080x1920:fps=24,setsar=1,drawbox=y=1500:h=330:color=black@0.55:t=fill,drawtext=fontfile={FONT}:text='{l1}':fontsize=64:fontcolor=white:x=(w-text_w)/2:y=1560:shadowcolor=0xff2e88:shadowx=3:shadowy=3,drawtext=fontfile={FONT}:text='{l2}':fontsize=54:fontcolor=0x00e5ff:x=(w-text_w)/2:y=1650,fade=t=in:st=0:d=0.4,fade=t=out:st={d-0.4}:d=0.4[v{i}]")
filters.append(''.join(f'[v{i}]' for i in range(len(scenes)))+f'concat=n={len(scenes)}:v=1:a=0[vout]')
cmd=['ffmpeg','-y']+inputs+['-i',f'{OUT}/music.wav','-filter_complex',';'.join(filters),'-map','[vout]','-map',f'{len(scenes)}:a','-c:v','libx264','-pix_fmt','yuv420p','-r','24','-preset','ultrafast','-crf','23','-c:a','aac','-shortest',f'{OUT}/dreamfall-trailer-vertical.mp4']
print(subprocess.run(cmd,capture_output=True,text=True).stderr[-2000:])
