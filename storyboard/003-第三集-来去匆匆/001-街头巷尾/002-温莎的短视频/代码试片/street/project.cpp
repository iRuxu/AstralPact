// Perspective projection of articulated patches onto the camera plane.
// Grid samples store camera x, y, w and local illumination at each vertex.
#include <algorithm>
#include <cmath>
using namespace std;
struct Vertex {float x, y, w, light;};
struct Pixel {float u, v, light;};
extern "C" void project(int nx,int ny,float step,const Vertex *p,int width,int height,Pixel *output){
    auto tri = [&](int ai,int bi,int ci){
        auto a=p[ai], b=p[bi], c=p[ci];
        float bx=b.x-a.x, by=b.y-a.y, cx=c.x-a.x, cy=c.y-a.y;
        float det=bx*cy-by*cx;
        if (det<1.e-6f) return;
        int yl=max(0,(int)ceil(min(a.y,min(b.y,c.y))));
        int yh=min(height-1,(int)floor(max(a.y,max(b.y,c.y))));
        int xl=max(0,(int)ceil(min(a.x,min(b.x,c.x))));
        int xh=min(width-1,(int)floor(max(a.x,max(b.x,c.x))));
        for (int y=yl;y<=yh;++y) for (int x=xl;x<=xh;++x){
            float b0=((x-a.x)*cy-(y-a.y)*cx)/det;
            float c0=((y-a.y)*bx-(x-a.x)*by)/det;
            float a0=1.f-b0-c0;
            if (min(a0,min(b0,c0))<-1.e-5f) continue;
            a0/=a.w; b0/=b.w; c0/=c.w;
            float s=1.f/(a0+b0+c0);
            output[y*width+x]=Pixel{
                (a0*(ai%nx)+b0*(bi%nx)+c0*(ci%nx))*step*s,
                (a0*(ai/nx)+b0*(bi/nx)+c0*(ci/nx))*step*s,
                (a0*a.light+b0*b.light+c0*c.light)*s};
        }
    };
    for (int j=0;j<ny-1;++j) for (int i=0;i<nx-1;++i){
        int k=j*nx+i;
        tri(k,k+1,k+nx); tri(k+1,k+nx+1,k+nx);
    }
}
