import { Config } from "@remotion/cli/config";

// Use Remotion's official chrome-headless-shell (NEVER desktop Google Chrome.app,
// which has a known macOS Retina Viz compositor tiling bug under Page.captureScreenshot!)
Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(98);
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer("angle");
