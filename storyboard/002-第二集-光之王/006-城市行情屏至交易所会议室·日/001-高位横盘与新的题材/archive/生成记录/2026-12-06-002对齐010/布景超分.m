#import <Foundation/Foundation.h>
#import <CoreImage/CoreImage.h>
#import <VideoToolbox/VideoToolbox.h>
#import <CoreMedia/CoreMedia.h>
#import <CoreVideo/CoreVideo.h>
static CVPixelBufferRef createBuffer(NSDictionary *attrs) {
 NSNumber *fmt=[attrs[(id)kCVPixelBufferPixelFormatTypeKey] firstObject];CVPixelBufferRef buf=NULL;
 CVReturn ret=CVPixelBufferCreate(NULL,[attrs[(id)kCVPixelBufferWidthKey] integerValue],[attrs[(id)kCVPixelBufferHeightKey] integerValue],fmt.unsignedIntValue,(__bridge CFDictionaryRef)@{(id)kCVPixelBufferIOSurfacePropertiesKey:@{},(id)kCVPixelBufferMetalCompatibilityKey:@YES},&buf);
 return ret==kCVReturnSuccess?buf:NULL;
}
int main(int argc,const char *argv[]){@autoreleasepool {
 if(argc!=3)return 1;
 NSURL *input=[NSURL fileURLWithPath:@(argv[1])];NSURL *out=[NSURL fileURLWithPath:@(argv[2])];
 CIImage *im=[CIImage imageWithContentsOfURL:input];NSInteger w=im.extent.size.width,h=im.extent.size.height;
 VTSuperResolutionScalerConfiguration *c=[[VTSuperResolutionScalerConfiguration alloc]initWithFrameWidth:w frameHeight:h scaleFactor:4 inputType:VTSuperResolutionScalerConfigurationInputTypeImage usePrecomputedFlow:NO qualityPrioritization:VTSuperResolutionScalerConfigurationQualityPrioritizationNormal revision:VTSuperResolutionScalerConfiguration.defaultRevision];
 if(!c)return 2;
 if(c.configurationModelStatus!=VTSuperResolutionScalerConfigurationModelStatusReady){
   dispatch_semaphore_t done=dispatch_semaphore_create(0);__block NSError *err=nil;
   [c downloadConfigurationModelWithCompletionHandler:^(NSError *e){err=e;dispatch_semaphore_signal(done);}];
   if(dispatch_semaphore_wait(done,dispatch_time(DISPATCH_TIME_NOW,50*NSEC_PER_SEC))!=0){NSLog(@"model %.2f",c.configurationModelPercentageAvailable);return 3;}
   if(err){NSLog(@"%@",err);return 4;}
 }
 NSError *error=nil; VTFrameProcessor *pr=[VTFrameProcessor new];
 if(![pr startSessionWithConfiguration:c error:&error]){NSLog(@"%@",error);return 5;}
 CVPixelBufferRef in=createBuffer(c.sourcePixelBufferAttributes), outbuf=createBuffer(c.destinationPixelBufferAttributes);if(!in||!outbuf)return 6;
 CGColorSpaceRef color=CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
 CIContext *ctx=[CIContext contextWithOptions:@{kCIContextWorkingColorSpace:(__bridge id)color}];
 [ctx render:im toCVPixelBuffer:in bounds:im.extent colorSpace:color];
 VTFrameProcessorFrame *src=[[VTFrameProcessorFrame alloc]initWithBuffer:in presentationTimeStamp:kCMTimeZero];
 VTFrameProcessorFrame *dst=[[VTFrameProcessorFrame alloc]initWithBuffer:outbuf presentationTimeStamp:kCMTimeZero];
 VTSuperResolutionScalerParameters *p=[[VTSuperResolutionScalerParameters alloc]initWithSourceFrame:src previousFrame:nil previousOutputFrame:nil opticalFlow:nil submissionMode:VTSuperResolutionScalerParametersSubmissionModeRandom destinationFrame:dst];
 if(![pr processWithParameters:p error:&error]){NSLog(@"%@",error);return 7;}
 CIImage *output=[CIImage imageWithCVPixelBuffer:outbuf options:@{kCIImageColorSpace:(__bridge id)color}];
 BOOL ok=[ctx writePNGRepresentationOfImage:output toURL:out format:kCIFormatRGBA8 colorSpace:color options:@{} error:&error];
 [pr endSession];CVPixelBufferRelease(in);CVPixelBufferRelease(outbuf);CGColorSpaceRelease(color);
 if(!ok){NSLog(@"%@",error);return 8;}
 NSLog(@"rendered %.0fx%.0f",output.extent.size.width,output.extent.size.height);
}return 0;}
