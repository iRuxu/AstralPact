import Foundation
import Metal
let args = CommandLine.arguments
let folder = URL(fileURLWithPath:ProcessInfo.processInfo.environment["W"]!)
let device=MTLCreateSystemDefaultDevice()!
let queue=device.makeCommandQueue()!
let library=try device.makeLibrary(source:String(contentsOfFile:args[1],encoding:.utf8),options:nil)
func shader(_ name:String) throws -> MTLComputePipelineState {
    try device.makeComputePipelineState(function:library.makeFunction(name:name)!)
}
let stage=try shader("stage"), lens=try shader("lens"), dof=try shader("dof")
let integrate=try shader("integrate")
let w=3840,h=2160
func texture(_ name:String="",_ width:Int=w,_ height:Int=h) -> MTLTexture {
    let d=MTLTextureDescriptor.texture2DDescriptor(pixelFormat:.rgba8Unorm,width:width,height:height,mipmapped:false)
    d.storageMode = .shared
    d.usage=[.shaderRead,.shaderWrite]
    let t=device.makeTexture(descriptor:d)!
    if name != "" {
        let data=try! Data(contentsOf:folder.appendingPathComponent(name+".raw"))
        precondition(data.count==width*height*4)
        data.withUnsafeBytes { t.replace(region:MTLRegionMake2D(0,0,width,height),mipmapLevel:0,withBytes:$0.baseAddress!,bytesPerRow:width*4) }
    }
    return t
}
let src=texture("studio"), clean=texture("clean"), rig=texture("rig"), wolf=texture("wolf"), street=texture("squirrel"), matte=texture("matte"), ui=texture("ui",1024,512)
let cover=texture("cover"),live=texture(),scene=texture(),final=texture()
let samples=(0..<5).map{_ in texture()}
var frame=Data(count:w*h*4)
for word in args.dropFirst(2) {
    let n=Int(word)!
    if n>=168 && ProcessInfo.processInfo.environment["STREET"]=="1" {
        var part=Data()
        while part.count<frame.count {
            let next=try FileHandle.standardInput.read(upToCount:frame.count-part.count)!
            part.append(next)
        }
        part.withUnsafeBytes {street.replace(region:MTLRegionMake2D(0,0,w,h),mipmapLevel:0,withBytes:$0.baseAddress!,bytesPerRow:w*4)}
    }
    let cb=queue.makeCommandBuffer()!
    func run(_ s:MTLComputePipelineState,_ textures:[MTLTexture],_ offset:Float=0) {
        var time=(Float(n)+offset)/24
        let e=cb.makeComputeCommandEncoder()!
        e.setComputePipelineState(s)
        e.setBytes(&time,length:4,index:0)
        for (i,t) in textures.enumerated(){e.setTexture(t,index:i)}
        e.dispatchThreads(MTLSize(width:w,height:h,depth:1),threadsPerThreadgroup:MTLSize(width:16,height:16,depth:1))
        e.endEncoding()
    }
    for i in 0..<5 {
        // 180-degree shutter. Sample to the right of each editorial cut.
        let offset:Float = [0,120,168].contains(n) ? 0.05*Float(i) : 0.1*Float(i-2)
        run(stage,[src,clean,rig,live,cover],offset)
        run(lens,[live,wolf,street,matte,ui,samples[i]],offset)
    }
    run(integrate,samples+[scene])
    if n>=168 {run(dof,[scene,final])}
    cb.commit();cb.waitUntilCompleted()
    if let err=cb.error {throw err}
    frame.withUnsafeMutableBytes { (n>=168 ? final:scene).getBytes($0.baseAddress!,bytesPerRow:w*4,from:MTLRegionMake2D(0,0,w,h),mipmapLevel:0) }
    try FileHandle.standardOutput.write(contentsOf:frame)
}
