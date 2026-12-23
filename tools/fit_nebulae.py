"""Mede a forma de nebulosas reais e gera js/data/nebula-shapes.js.

Entrada: recortes de 600 px do Digitized Sky Survey 2 (serviço hips2fits, do CDS), um por objeto, centrados em ra/dec com o campo `fov`
de js/data/nebulae.js. As estrelas são removidas e o gás é ajustado por somas de gaussianas. As imagens não fazem parte do repositório.
Os caminhos abaixo são os da máquina em que o banco foi gerado: ajuste load() e o destino para rodar de novo. Requer numpy, opencv e torch.
Depois do ajuste, foram retirados à mão os resíduos de Alnitak em ngc2024 e o ruído de fundo em b68.
"""
import glob,sys,numpy as np,cv2,torch,json
torch.set_num_threads(2)
S=dict(m42='s9f2sp',ic434='eyvazx',ngc2024='f0jv8n',m8='f68mfk',m20='i6u6iv',m16='8a8n77',m17='jtytpg',carina='196qmb',rosette='ea8q9u',ic1396='0r1ojm',ngc6357='p96ezm',ngc6334='se5ke5',ngc2264='xmq5lv',ic2944='lwv2i5',ngc3603='xlx230',ngc7380='c0ysl4',ngc6188='yqwg07',ic2177='3mrr1f',ngc2359='t7zdw0',ngc7023='58typ8',pleiades='5p58nd',ic2118='oavzm5',rhooph='mid372',ngc346='5yiiq6',westerlund2='5j5i4a',ngc1977='118z3s',ngc1333='fmx4uz',sadr='4buqxw',b68='t4fxjb',ngc2261='234rd3',ngc7000='wnhiwl',heart='p0207h',soul='lul4bz',ngc281='9kqize',ngc1499='ge3pu8',ngc6888='t62xju',ic405='vpo0vd',tarantula='2h0q5v',m78='6ettx4',veil='t3g5su',ic443='7glvww')
# estrelas brilhantes a apagar: x,y,raio em pixels do recorte de 600
STAR=dict(m42=[(284,540,48),(327,582,20),(31,90,12),(50,553,14),(401,29,12)],ic434=[(330,45,60),(580,375,50),(219,204,20),(47,231,18)],ngc2024=[(540,370,112)],ngc2264=[(303,170,32),(225,197,14)],ic2944=[(324,237,34)],ngc7023=[],sadr=[(291,306,28)],rhooph=[(198,548,45),(444,433,26),(370,558,16),(575,86,12)],ic2118=[(505,335,24),(537,50,12)],ngc7000=[(55,342,16),(405,269,18)],ic1396=[(189,66,18),(296,303,12)],ngc1499=[(422,421,26),(526,562,14)],ic405=[(345,365,16),(410,282,10)],veil=[(486,312,14),(224,487,6)],ngc2261=[(46,82,30)],m20=[(162,48,18),(443,115,24),(90,228,14)],ngc1977=[(549,273,20)],m78=[(551,332,12),(97,425,10)],ngc1333=[(378,467,14),(258,202,14)],pleiades=[(151,313,28),(266,298,30),(380,220,18),(445,297,26),(346,346,14),(422,190,14),(424,78,12),(207,504,12),(224,33,10)])
def load(n):
    a=cv2.imread([f for f in glob.glob('/tmp/claude-tool-results/*/*blob*.jpg') if S[n] in f][0])[100:700,100:700,::-1].astype(np.float32)/255
    m=np.zeros((600,600),np.uint8)
    for x,y,r in STAR.get(n,[]): cv2.circle(m,(x,y),r+3,255,-1)
    u=(a*255).astype(np.uint8)
    if m.any(): u=cv2.inpaint(u,m,5,cv2.INPAINT_TELEA)
    k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7) if n not in('ngc3603','westerlund2','ngc346','ngc6888','tarantula','ngc2359','m16','m17') else (9,9))
    if n=='b68': u=cv2.medianBlur(u,31)
    else: u=cv2.morphologyEx(u,cv2.MORPH_OPEN,k); u=cv2.medianBlur(u,9)
    return u.astype(np.float32)/255
def maps(n):
    u=load(n); u=cv2.GaussianBlur(u,(0,0),1.6); r,g,b=[u[...,i] for i in range(3)]
    if n in('ic443','ic1396'): b=np.minimum(b,r*.5)
    A=r.copy(); B=np.clip(b-r*.55,0,1)
    if n=='b68': A=1-np.clip(r/np.percentile(r,60),0,1); B*=0
    if n=='ic1396':
        yy,xx=np.mgrid[:600,:600]; A[(yy-600)>-(xx-250)*.62]*=.35
    if n=='ngc6188': A[:55]=A[56]
    q=np.percentile(A,12 if n!='b68' else 55); A=np.clip(A-q,0,1); B=np.clip(B-np.percentile(B,30)-.01,0,1)
    yy,xx=(np.mgrid[:600,:600]-299.5)/300; w=np.clip((1-np.hypot(xx,yy))/.24,0,1); w=w*w*(3-2*w)
    A=cv2.resize(A*w,(96,96),interpolation=cv2.INTER_AREA); B=cv2.resize(B*w,(96,96),interpolation=cv2.INTER_AREA)
    s=max(A.max(),1e-3) if B.max()<A.max() else B.max(); return A/s,B/s
yy,xx=np.mgrid[:96,:96]; X=torch.tensor((xx+.5)/48-1,dtype=torch.float32); Y=torch.tensor(1-(yy+.5)/48,dtype=torch.float32)
def ren(p): # x,y,ls1,ls2,th,a
    x,y,a,b,t,h=[p[:,i][:,None,None] for i in range(6)]; dx=X-x;dy=Y-y;c,s=torch.cos(t),torch.sin(t); u=(dx*c+dy*s)*torch.exp(-a);v=(-dx*s+dy*c)*torch.exp(-b)
    return (h*torch.exp(-(u*u+v*v))).sum(0)
def fit(T,N,it=420):
    if T.max()<.06: return np.zeros((0,6)),np.zeros_like(T)
    T=torch.tensor(T); P=torch.zeros((0,6)); G=torch.Generator().manual_seed(1)
    for stage,(n,s) in enumerate([(N//6,.22),(N//3,.1),(N-N//6-N//3,.045)]):
        R=(T-(ren(P) if len(P) else 0)).detach().numpy(); R=cv2.GaussianBlur(R,(0,0),s*24); new=[]
        for _ in range(n):
            i=np.unravel_index(np.abs(R).argmax(),R.shape); h=R[i]; new.append([(i[1]+.5)/48-1,1-(i[0]+.5)/48,np.log(s),np.log(s*.8),.1,h*.8]); R-=h*np.exp(-(((xx-i[1])**2+(yy-i[0])**2)/(s*48)**2))
        P=torch.cat([P.detach(),torch.tensor(new,dtype=torch.float32)]).requires_grad_(True); o=torch.optim.Adam([P],lr=.012)
        for k in range(it):
            o.zero_grad(); e=ren(P)-T; l=(e*e).mean()+.15*e.abs().mean()*.1; l.backward(); o.step()
            with torch.no_grad(): P[:,2:4].clamp_(np.log(.016),np.log(.9)); P[:,:2].clamp_(-1.05,1.05); P[:,5].clamp_(-1.5,2)
    return P.detach().numpy(),ren(P).detach().numpy()
A64='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'
R=[(-1.1,1.1),(-1.1,1.1),(np.log(.015),0),(np.log(.015),0),(0,np.pi),(-1.55,2.05)]
def enc(P):
    o=''
    for p in P:
        p=p.copy();p[4]%=np.pi
        for v,(a,b) in zip(p,R): q=int(round(np.clip((v-a)/(b-a),0,1)*4095)); o+=A64[q>>6]+A64[q&63]
    return o
if __name__=='__main__':
    names=sys.argv[1:] or list(S); out={}; tiles=[]
    for n in names:
        A,B=maps(n); p,ra=fit(A,96); q,rb=fit(B,28); out[n]=[enc(p),enc(q)]
        rgb=lambda a,b:np.clip(np.dstack([a,a*.55+b*.6,a*.3+b]),0,1)
        tiles.append(np.hstack([cv2.resize(load(n),(192,192)),cv2.resize(rgb(A,B),(192,192)),cv2.resize(rgb(ra,rb),(192,192))])); print(n,'rms %.4f'%np.sqrt(((ra-A)**2).mean()),flush=True)
    json.dump(out,open('/home/claude/dev/shapes.json','w'))
    while len(tiles)%3: tiles.append(np.zeros_like(tiles[0]))
    im=np.vstack([np.hstack(tiles[i:i+3]) for i in range(0,len(tiles),3)]); cv2.imwrite('/home/claude/dev/fit.png',(im[...,::-1]*255).clip(0,255).astype(np.uint8))
