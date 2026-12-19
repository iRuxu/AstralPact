#import <Foundation/Foundation.h>
#import <Metal/Metal.h>
#import <MetalFX/MetalFX.h>
#import <CoreImage/CoreImage.h>
#import <ImageIO/ImageIO.h>
int main(int argc, const char *argv[]) { @autoreleasepool {
    if(argc!=3) return 2;
    id<MTLDevice> dev=MTLCreateSystemDefaultDevice();
    if(!dev || ![MTLFXSpatialScalerDescriptor supportsDevice:dev]) return 3;
    NSURL *src=[NSURL fileURLWithPath:@(argv[1])], *dst=[NSURL fileURLWithPath:@(argv[2])];
    CIImage *im=[CIImage imageWithContentsOfURL:src]; if(!im) return 4;
    NSInteger w=im.extent.size.width, h=im.extent.size.height;
    // Center crop to the nearest full 16:9 pixel grid before scaling.
    NSInteger unit=MIN(w/16,h/9), iw=unit*16, ih=unit*9;
    im=[im imageByCroppingToRect:CGRectMake((w-iw)/2,(h-ih)/2,iw,ih)];
    im=[im imageByApplyingTransform:CGAffineTransformMakeTranslation(-im.extent.origin.x,-im.extent.origin.y)];
    MTLFXSpatialScalerDescriptor *d=[MTLFXSpatialScalerDescriptor new];
    d.colorTextureFormat=MTLPixelFormatBGRA8Unorm; d.outputTextureFormat=d.colorTextureFormat;
    d.inputWidth=iw; d.inputHeight=ih; d.outputWidth=3840; d.outputHeight=2160;
    d.colorProcessingMode=MTLFXSpatialScalerColorProcessingModePerceptual;
    id<MTLFXSpatialScaler> sc=[d newSpatialScalerWithDevice:dev]; if(!sc)return 5;
    MTLTextureDescriptor *a=[MTLTextureDescriptor texture2DDescriptorWithPixelFormat:d.colorTextureFormat width:iw height:ih mipmapped:NO];
    MTLTextureDescriptor *b=[MTLTextureDescriptor texture2DDescriptorWithPixelFormat:d.outputTextureFormat width:3840 height:2160 mipmapped:NO];
    a.usage=sc.colorTextureUsage|MTLTextureUsageShaderRead|MTLTextureUsageShaderWrite|MTLTextureUsageRenderTarget;
    b.usage=sc.outputTextureUsage|MTLTextureUsageShaderRead; a.storageMode=MTLStorageModePrivate;b.storageMode=MTLStorageModePrivate;
    id<MTLTexture> input=[dev newTextureWithDescriptor:a],output=[dev newTextureWithDescriptor:b];
    CIContext *ctx=[CIContext contextWithMTLDevice:dev]; CGColorSpaceRef srgb=CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    id<MTLCommandQueue> queue=[dev newCommandQueue]; id<MTLCommandBuffer> cb=[queue commandBuffer];
    [ctx render:im toMTLTexture:input commandBuffer:cb bounds:CGRectMake(0,0,iw,ih) colorSpace:srgb];
    sc.colorTexture=input; sc.outputTexture=output; sc.inputContentWidth=iw;sc.inputContentHeight=ih;
    [sc encodeToCommandBuffer:cb];[cb commit];[cb waitUntilCompleted]; if(cb.error){NSLog(@"%@",cb.error);return 6;}
    CIImage *res=[CIImage imageWithMTLTexture:output options:@{kCIImageColorSpace:(__bridge id)srgb}];
    NSError *err=nil;
    BOOL ok=[ctx writePNGRepresentationOfImage:res toURL:dst format:kCIFormatRGBA8 colorSpace:srgb options:@{} error:&err];
    if(!ok)NSLog(@"%@",err); CGColorSpaceRelease(srgb);return ok?0:7;
}}
