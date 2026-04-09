/**
 * Web Worker for handling image raster-to-vector and conversion tasks
 * off the main UI thread.
 */

self.onmessage = (event: MessageEvent) => {
  const { imageData, action } = event.data;

  if (action === "simulate_conversion") {
    // Basic Grayscale/Edge Detection Simulation
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      // Calculate luminance
      const avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
      // High contrast thresholding (simulating edge separation)
      const threshold = avg > 128 ? 255 : 0;
      data[i] = threshold;     // r
      data[i + 1] = threshold; // g
      data[i + 2] = threshold; // b
      // alpha remains data[i+3]
    }

    self.postMessage({
      status: "success",
      imageData: imageData,
    });
  } else {
    self.postMessage({
      status: "error",
      error: "Unknown action",
    });
  }
};
