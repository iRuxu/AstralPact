"""008 后景，保持摄影机不动，焦点和手持留给主合成。Python 3, numpy, opencv-python-headless, c++, ffmpeg."""
import ctypes as ct
import math
import subprocess
import sys
from pathlib import Path
import cv2 as cv
import numpy as np

HERE = Path(__file__).resolve().parent
TMP = HERE.parents[5] / ".kacha/tmp/windsor/street"
TMP.mkdir(exist_ok=True, parents=True)
subprocess.run(["c++", "-std=c++17", "-O3", "-shared", "-fPIC", str(HERE/"project.cpp"), "-o", str(TMP/"mesh.so")], check=True)
project = ct.CDLL(str(TMP/"mesh.so")).project
project.argtypes = [ct.c_int,ct.c_int,ct.c_float,ct.c_void_p,ct.c_int,ct.c_int,ct.c_void_p]
project.restype = None
cv.setNumThreads(4)
FRAME = cv.imread(str(next(HERE.parents[1].glob("008-*.png"))))
assert FRAME.shape[:2] == (2160, 3840)
# Work in a calibration space of 2560×1440. Only the left side is animated.
K=1.5
W,H=2160,2160
SOURCE = FRAME[:,:W].copy()

def silhouette(coords, cutouts=()):
    mask = np.zeros((H,W), np.uint8)
    for loop,fill in [(coords,255)]+[(c,0) for c in cutouts]:
        pts=np.fromstring(loop,sep=" ").reshape(-1,2)
        cv.fillPoly(mask, [np.rint(pts*K).astype('int32')], fill)
    return mask

def dilate(a,r):
    k=2*int(abs(r)*K)+1
    return (cv.dilate if r>0 else cv.erode)(a, cv.getStructuringElement(cv.MORPH_ELLIPSE,(k,k)))

def blur(a,r):
    return cv.GaussianBlur(a,(0,0),K*r)

def mix(base, layer, mask):
    return cv.blendLinear(base,layer,1-mask,mask)

def repair(img,m,r=3):
    # Nearby street pixels extend behind moving contours.
    half=cv.resize(img,None,fx=.5,fy=.5,interpolation=cv.INTER_AREA)
    plate=cv.inpaint(half,cv.resize(m,half.shape[1::-1]),r,cv.INPAINT_TELEA)
    return mix(img,cv.resize(plate,img.shape[1::-1]),blur(m,1.3).astype('f')/255)

# Hold out the thumb and the knitted cuff on the foreground plane.
hand = silhouette("""1445 120 1403 609 1393 590 1377 582 1360 585 1340 602 1305 648 1260 714 1220 790 1205 827 1153 902
    1111 958 1080 1046 1050 1117 1009 1130 987 1156 946 1220 923 1255 887 1303 856 1320 816 1343 771 1375
    730 1418 720 1445 1450 1445""")
shell=blur(dilate(hand,1.1),1.55).astype('f')/255
tail = silhouette("""1062 520 1096 457 1120 432 1127 407 1139 423 1182 388 1177 410 1210 385 1206 395 1246 380 1235 393 1287 385
    1284 399 1323 406 1309 408 1346 430 1364 459 1369 487 1376 536 1371 586 1345 630 1194 841 1159 814 1100 620""")
bh=silhouette("""500 340 477 318 472 293 476 268 487 251 517 225 523 208 535 198 568 188 604 180 637 180 654 184
    680 198 697 188 705 191 708 214 704 222 721 245 727 265 744 281 737 295 737 319 750 342 771 364 774 373
    768 382 758 390 739 396 728 408 709 407 679 397 660 391 640 392 585 377 542 362""")
arm=silhouette("""693 640 703 615 723 602 748 602 767 581 781 573 788 568 809 555 816 553 821 555 824 561
    821 570 801 590 800 596 812 600 828 599 848 592 854 593 859 599 858 605 846 615 844 626 832 639
    824 642 819 649 808 653 800 654 790 662 769 669 749 683 715 690""")
phone=silhouette("""352 601 377 577 394 570 427 574 464 581 479 575 509 567 526 536 544 525 573 516 585 493 593 488
    649 502 652 508 636 547 635 557 627 562 634 569 630 581 624 588 621 598 610 604 594 617 573 625 541 630
    516 638 471 677 447 687 402 687 369 676 350 655""")
badger = silhouette("""490 359 501 331 644 381 686 399 722 424 736 454 749 526 754 545 760 570 771 585 785 636 794 674
    783 690 764 701 732 704 718 699 730 726 728 742 719 751 723 778 716 786 727 810 725 855 730 864
    724 884 731 950 724 950 727 972 716 1015 701 1043 693 1051 700 1109 692 1124 692 1199 687 1221
    675 1250 671 1286 668 1292 665 1332 677 1352 681 1392 677 1396 636 1401 603 1401 577 1394 572 1366 554 1354
    549 1342 552 1293 525 1294 505 1289 490 1269 489 1230 491 1181 471 1141 468 1100 455 1084
    442 1058 440 1021 428 1000 416 965 416 925 408 922 412 881 418 873 413 833 421 794 406 785
    409 751 395 732 397 706 399 687 373 682 351 668 332 630 337 603 331 575 337 557 346 509
    371 445 394 406 420 390""")
sh=silhouette("""907 394 928 375 944 337 961 326 993 319 1002 310 1038 261 1085 231 1072 262 1059 310 1057 331
    1093 300 1131 277 1171 257 1151 302 1135 358 1113 376 1105 406 1110 439 1095 462 1059 493 1022 510
    977 488 961 481 935 473 923 464 915 434 907 427 904 411""")
sa=silhouette("""892 696 876 662 881 638 894 624 895 604 866 578 851 564 848 547 843 534 849 531 860 536
    866 536 873 544 878 548 882 557 892 557 883 536 885 529 891 526 899 534 915 557 923 567
    942 591 956 625 961 684 942 710 913 716""")
squirrel=silhouette("""911 590 927 542 940 523 981 506 967 470 1063 482 1068 497 1123 515 1136 529 1171 594
    1194 646 1205 667 1207 703 1204 725 1198 750 1180 763 1170 789 1158 789 1183 857 1112 1019
    1020 1188 972 1188 963 1144 924 1146 898 1142 878 1132 872 1118 879 1082 838 1065
    822 1051 826 1031 861 942 901 869 873 855 866 844 869 819 880 790 879 778 895 740 911 730
    919 717 895 705 884 689""")
car=silhouette("""-2 547 69 547 119 553 164 561 207 597 232 633 259 652 277 683 287 726 290 798 282 843
    274 851 232 856 177 879 156 897 149 913 137 918 -2 921""")

# A small strip of the road and railing must become visible when the car rolls past.
# Reproject the strip in the same vanishing direction as the yellow lane stripe.
plate=SOURCE.copy()
v,u=np.mgrid[:H,:W].astype('f')/K
# Replace missing asphalt with a projection of the exposed road near the curb.
sx=296+np.abs((u+24)%80-40)*1.54
sy=700+(v-700-.115*(sx-u))/(1+.0031*(sx-u))
railing_x = 191+(u-161)%50
railing_y = 564+(v-564-.06*(railing_x-u))/(1+.001*(railing_x-u))
rail=cv.remap(SOURCE,railing_x*K,np.minimum(railing_y,615+(railing_x-224)*1.1)*K,cv.INTER_LINEAR)
rail_base=cv.remap(SOURCE,(285+(u%34))*K,(690+(railing_y-682)*.6).clip(677,701)*K,cv.INTER_LINEAR)
rail=mix(rail,rail_base,np.clip((railing_y-648)/16,0,1))
road=cv.remap(SOURCE,sx*K,np.clip(sy,700,801)*K,cv.INTER_LINEAR)
# Use the line of the curb and the crossing as separate depth constraints.
asphalt_y=770+(v-770)*.38+(u-300)*.1
asphalt=cv.remap(SOURCE,(350+np.sin(u*.04)*31)*K,asphalt_y.clip(744,802)*K,cv.INTER_CUBIC)
road=mix(road,asphalt,np.clip((v-732+(u-300)*.15)/28,0,1))
road=mix(road,SOURCE,np.clip((v-840+(u-300)*.53)/28,0,1))
fill=mix(rail,road,np.clip((sy-696)*.12,0,1))
road_coverage=np.clip((335-u)/48,0,1)*np.clip((v-728)/18,0,1)*np.clip((877-v-(u-300)*.53)/12,0,1)
plate=mix(plate,blur(fill,2.1),np.maximum(blur(dilate(car,13),4).astype('f')/255,road_coverage))
del sx,sy,road,rail,fill,railing_x,railing_y,rail_base
# Only the narrow band near the silhouettes will ever be revealed.
def perimeter(mask,margin):
    return cv.subtract(dilate(mask,4),dilate(mask,-margin))

bcut=badger|bh|phone|arm
scut=squirrel|sa|sh|tail
# Broad, low-frequency background behind the two passersby.
behind=dilate(bcut|scut,10)
mini=cv.resize(plate,(540,540),interpolation=cv.INTER_AREA)
mini=cv.inpaint(mini,cv.resize(behind,(540,540)),5,cv.INPAINT_NS)
plate=mix(plate,cv.resize(blur(mini,.8),(W,H),interpolation=cv.INTER_CUBIC),blur(behind,3).astype('f')/255)
ear_halo=np.clip((u-970)/74,0,1)*np.clip((1178-u)/21,0,1)*np.clip((v-225)/37,0,1)*np.clip((425-v)/56,0,1)
canopy=cv.remap(SOURCE, (u+164)*K, (v+32)*K, cv.INTER_CUBIC,borderMode=cv.BORDER_REPLICATE)
plate=mix(plate,blur(canopy,6),ear_halo*.85)
base_b=repair(SOURCE,dilate(bh|arm|phone,3)&badger)
folds=cv.remap(SOURCE,(u+(v-667)*.13)*K,(647+(647-v)*.42)*K,cv.INTER_CUBIC)
skin=np.clip((u-539)*.08,0,1)*np.clip((651-u)*.08,0,1)*np.clip((v-518)*.06,0,1)*np.clip((646-v)*.07,0,1)
base_b=mix(base_b,cv.convertScaleAbs(folds,alpha=.78),skin)
del folds,skin
base_s=repair(SOURCE,perimeter(sh|sa,46)&squirrel)
base_tail=repair(SOURCE,(perimeter(sh|squirrel,43)|perimeter(hand,35))&tail)
base_tail=repair(base_tail,hand&tail)


def smooth(t):
    x=np.clip(t,0,1)
    return x*x*(3-2*x)

def bump(t,center,width):
    return math.exp(-((t-center)/width)**2)

def weight(x,y,cx,cy,rx,ry):
    return np.exp(-((x-cx)/rx)**2-((y-cy)/ry)**2)

def rotate(x,y,cx,cy,angle):
    sn=np.sin(np.radians(angle))
    cs=np.cos(np.radians(angle))
    return cx+(x-cx)*cs-(y-cy)*sn, cy+(x-cx)*sn+(y-cy)*cs

class Patch:
    def __init__(self,mask,texture,edge=1.25,cell=9,flat=False):
        l,t,w,h=cv.boundingRect(mask)
        self.l=max(l-24,0)
        self.t=max(t-24,0)
        self.b=min(H,t+h+24)
        self.r=min(W,l+w+24)
        self.roi=np.s_[self.t:self.b,self.l:self.r]
        self.texture=texture[self.roi].copy()
        self.cell=cell
        a=mask[self.roi]
        self.alpha=blur(dilate(a,-.7),edge).astype('f')/255
        self.y,self.x=np.mgrid[self.t:self.b+cell:cell,self.l:self.r+cell:cell].astype('f')/K
        # A smooth half-ellipsoid depth profile between the contour and the core.
        distance=cv.distanceTransform(a,cv.DIST_L2,5)
        d=cv.resize(distance,self.x.shape[1::-1],interpolation=cv.INTER_AREA)
        self.depth=0*d if flat else np.sqrt(np.maximum(0,d*(192-np.minimum(d,146))))/K
        self.light=1+np.zeros_like(d)

    def draw(self,out,x,y,z,light,ink=None):
        # Reproject a rest-pose surface through a 50 mm equivalent lens.
        f=3220.
        ox,oy=1280,720
        relative=(f-self.depth)/(f-z)
        x=((x-ox)*relative+ox)*K
        y=((y-oy)*relative+oy)*K
        l=max(0,int(x.min())); r=min(W,int(x.max())+2)
        t=max(0,int(y.min())); b=min(H,int(y.max())+2)
        if l>=r or t>=b: return
        p=np.stack([x-l,y-t,f-z,self.light*light],axis=-1).astype('f')
        channels=np.empty((b-t,r-l,3),'f')
        channels[:]=-1
        project(x.shape[1],x.shape[0],self.cell,p.ctypes.data,r-l,b-t,channels.ctypes.data)
        uv=np.ascontiguousarray(channels[:,:,:2])
        cmap,interp=cv.convertMaps(uv,None,cv.CV_16SC2)
        color=cv.remap(self.texture if ink is None else ink,cmap,interp,cv.INTER_CUBIC,borderMode=cv.BORDER_REPLICATE)
        alpha=cv.remap(self.alpha,cmap,interp,cv.INTER_LINEAR)
        color=cv.convertScaleAbs(color.astype('f')*channels[:,:,2:])
        out[t:b,l:r]=mix(out[t:b,l:r],color,alpha)

def body(p,side,t):
    # Weight transfers to the planted foot. Start with a small rise, then settle.
    x,y,z = p.x,p.y,p.depth
    step=smooth((t-.04)/.93)
    settle=bump(t,.64,.24)
    if side=="B":
        lean=1.4*step+1.65*bump(t,1.58,.55)-.38*bump(t,2.25,.28)
        dip=4.2*step+6.5*settle+1.4*math.sin(4.8*t)
        gain=step*16+8*bump(t,1.78,.37)
        weight_foot=smooth((1100-y)/395)
        x,y=rotate(x,y,604,868,.48*lean*weight_foot)
        y=y+dip*weight_foot
        z=z+gain*weight_foot
    else:
        lean=.78*step+1.53*bump(t,2.24,.44)
        dip=4*step+7.5*bump(t,.86,.27)+2.1*math.sin(t*5.3)
        anchored=smooth((1180-y)/444)
        x,y=rotate(x,y,1002,909,-lean*anchored)
        # Counterclockwise lean toward the listener.
        y=y+dip*anchored
        z=z+anchored*(42*step+13*bump(t,2.36,.39))
    return x,y,z

# Deep cloth is kept behind the forearms. The chin and wrist each pivot independently.
B=Patch(badger,base_b,.9)
BH=Patch(bh,SOURCE,1.6,5)
BA=Patch(arm,SOURCE,1.0,6)
BP=Patch(phone,SOURCE,1.0,7)
S=Patch(squirrel,base_s,1.2)
SH=Patch(sh,SOURCE,1.25,5)
SA=Patch(sa,SOURCE,1.,6)
T=Patch(tail,base_tail,11)
C=Patch(car,SOURCE,2.2,9,True)

def lids(p,eye,amount):
    if amount<.03: return None
    ink=p.texture.copy()
    xx,yy,w,h=eye
    x=round(K*xx-p.l)
    y=round(K*yy-p.t)
    width=round(w*K)
    height=round(h*K)
    a=ink[y-height:y+height,x-width:x+width]
    yy,xx=np.mgrid[-height:height,-width:width].astype('f')
    rim=np.sqrt(np.maximum(0,1-(xx/width)**2))*height
    arc=(2*amount-1)*rim
    mask=np.clip(rim-np.abs(yy),0,1)*np.clip(arc-yy,0,1)
    skin=ink[y-int(1.7*height):y-int(1.31*height),x-width:x+width]
    skin=blur(skin,1.4)
    skin=cv.resize(skin,(a.shape[1],a.shape[0]))
    skin=(skin*(1-.7*np.exp(-((arc-yy)/3)**2))[:,:,None]).astype(np.uint8)
    a[:]=mix(a,skin,blur(mask,.8))
    return ink

def render(t):
    dest=plate.copy()
    # The car rolls forward and decelerates at the crossing, retaining the adjacent shot's silhouette.
    progress=1-(1-t/3)**2
    z=C.depth+178*progress
    shadow=weight(u,v+.4*u,129-64*progress,953+7*progress,151,53)
    dest=cv.convertScaleAbs(dest.astype('f')*(1-.57*shadow[:,:,None]))
    # Spokes rotate under the wheel arches, about their real hub centres.
    cy,cx=np.mgrid[:C.texture.shape[0],:C.texture.shape[1]].astype('f')
    tint=C.texture.copy()
    for wheel_x,wheel_y,rw,rh in [(135,828,20,62),(268,781,13,54)]:
        ax,ay=wheel_x*K-C.l,wheel_y*K-C.t
        tx,ty=(cx-ax)/(rw*K),(cy-ay)/(rh*K)
        ax1,ay1=rotate(tx,ty,0,0,-65*progress)
        m=np.clip((.96-np.hypot(tx,ty))*5,0,1)
        tint=mix(tint,cv.remap(C.texture,(ax1*rw*K+ax).astype('f'),(ay1*rh*K+ay).astype('f'),cv.INTER_CUBIC),m)
    C.draw(dest,C.x-8*progress,C.y+19*progress,z,1+.025*math.sin(t*4),tint)

    x,y,z=body(T,"S",t)
    drag=smooth((900-y)/500)
    angle=(3.3*math.sin(4.65*t-.45)+.8*math.sin(9*t-1.2))*drag
    x,y=rotate(x,y,1123,805,angle)
    T.draw(dest,x,y,z+drag*14*np.sin(4.5*t),1+.035*np.sin(t*4.5)*drag)
    S.draw(dest,*body(S,"S",t),1+.01*math.sin(3*t))

    # Ears respond a few frames after the squirrel tips her chin up.
    x,y,z=body(SH,"S",t)
    rise=bump(t,1.32,.25)+.85*bump(t,2.42,.31)
    nod=bump(t,.72,.17)+.83*bump(t,1.74,.20)+.9*bump(t,2.76,.18)
    ang=4.3*rise-4.1*nod
    bend=smooth((363-y)/77)
    x,y=rotate(x,y,1055,368,bend*(4.6*bump(t,1.51,.13)-4.6*bump(t,1.68,.13)+3*bump(t,2.46,.18)))
    jaw=smooth((SH.y-424)/21)*smooth((1021-SH.x)/65)
    chatter=(.48+.5*math.cos(17*t)+.1*math.sin(9*t))*(bump(t,1.45,.45)+bump(t,2.43,.42))
    x,y=rotate(x,y,1004,425,(4.7-5.3*chatter)*jaw)
    x,y=rotate(x,y,1015,486,ang)
    z=z+rise*10-6*nod
    ink=lids(SH,(1001,377,23,15),bump(t,44/24,.06))
    SH.draw(dest,x,y,z,1+.009*ang,ink)

    x,y,z=body(SA,"S",t)
    arm_lift=.75*bump(t,.68,.24)+bump(t,1.36,.38)+.9*bump(t,2.23,.37)
    elbow=smooth((723-SA.y)/92)
    wrist=smooth((640-SA.y)/56)
    x,y=rotate(x,y,929,662,(10*arm_lift-3.8)*elbow)
    x,y=rotate(x,y,904,600,(-13.7*arm_lift+3)*wrist)
    SA.draw(dest,x,y,z+elbow*21*arm_lift,1+.053*arm_lift*elbow)

    B.draw(dest,*body(B,"B",t),1+.01*math.sin(3*t))
    x,y,z=body(BH,"B",t)
    nod=5.9*bump(t,.85,.25)+5.3*bump(t,1.88,.20)+3.2*bump(t,2.67,.22)
    ang=nod-2.7*bump(t,1.37,.37)-1.5*bump(t,2.24,.20)
    x,y=rotate(x,y,591,376,ang)
    lift=smooth((BH.x-570)/160)
    x=x+lift*3*math.sin(4.5*t)
    ink=lids(BH,(679,322,17,9),bump(t,26/24,.064)+bump(t,63/24,.059))
    BH.draw(dest,x,y,z+lift*11*math.sin(4.5*t),1-.007*ang,ink)

    x,y,z=body(BA,"B",t)
    palm=1.1*bump(t,.85,.3)+bump(t,1.86,.36)+.39*bump(t,2.49,.34)
    fore=smooth((BA.x-695)/63)
    wrist=smooth((BA.x-737)/51)
    x,y=rotate(x,y,713,666,(5-11*palm)*fore)
    x,y=rotate(x,y,755,632,(5-12*palm)*wrist)
    BA.draw(dest,x,y,z+fore*15*palm,1+.038*palm*fore)

    x,y,z=body(BP,"B",t)
    swing=bump(t,.54,.36)+1.26*bump(t,1.67,.44)+.59*bump(t,2.66,.41)
    fore=smooth((BP.x-350)/119)
    x,y=rotate(x,y,394,642,-4.15*swing*fore)
    BP.draw(dest,x,y,z+fore*18*swing,1+.016*swing*fore)
    out=FRAME.copy()
    out[:,:W]=mix(dest,SOURCE,shell)
    return out

if __name__=="__main__":
    if len(sys.argv)>1:
        for frame in map(int,sys.argv[1:]):
            frame_img=render(frame/24.)
            cv.imwrite(str(TMP/f"test{frame}.jpg"),cv.resize(frame_img[:,:W],(1440,1440),interpolation=cv.INTER_AREA),[cv.IMWRITE_JPEG_QUALITY,94])
    else:
        cmd=["ffmpeg","-nostdin","-y","-loglevel","error","-f","rawvideo","-pix_fmt","bgr24","-video_size","3840x2160","-framerate","24","-i","-",
            "-vf","scale=out_color_matrix=bt709:out_range=tv,format=yuv422p10le","-colorspace","bt709","-color_primaries","bt709","-color_trc","bt709",
            "-c:v","prores_ks","-profile:v","3","-bsf:v","prores_metadata=color_primaries=bt709:color_trc=bt709:colorspace=bt709","-movflags","+write_colr","-an",str(TMP/"street.mov")]
        with subprocess.Popen(cmd,stdin=subprocess.PIPE) as pipe:
            for frame in range(72):
                pipe.stdin.write(render(frame/24.))
                if frame%12==0: print(frame,flush=True)
            pipe.stdin.close()
            if pipe.wait(): raise RuntimeError("ffmpeg")
        (TMP/"street.mov").replace(TMP.parent/"street.mov")
