import React, { useRef, useState, useEffect } from "react";
import io from "socket.io-client";
import {
  Box,
  Tabs,
  Tab,
  Typography,
  Button,
  Paper,
  Grid,
  Alert,
  LinearProgress,
  Divider,
} from "@mui/material";

function TabPanel({ children, value, index, ...other }) {
  return (
    <div role="tabpanel" hidden={value !== index} {...other} style={{ width: "100%" }}>
      {value === index && <Box sx={{ p: 3, width: "100%" }}>{children}</Box>}
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState(0);

  // Camera selection (browser list used only to pick an index for backend)
  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState(undefined);

  useEffect(() => {
    if (tab === 2 && navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices.enumerateDevices().then((mediaDevices) => {
        const videoDevices = mediaDevices.filter((device) => device.kind === "videoinput");
        setDevices(videoDevices);
        if (videoDevices.length > 0) setSelectedDeviceId(videoDevices[0].deviceId);
      });
    }
  }, [tab]);

  // States
  const [image, setImage] = useState(null);
  const [imageResult, setImageResult] = useState(null);
  const [imageLoading, setImageLoading] = useState(false);

  const [video, setVideo] = useState(null);
  const [videoResult, setVideoResult] = useState(null);

  const [camCapturing, setCamCapturing] = useState(false);
  const [liveCrackCount, setLiveCrackCount] = useState(0);

  // --- NEW: Socket.IO for ultra-smooth live stream ---
  const socketRef = useRef(null);
  const [liveFrame, setLiveFrame] = useState(""); // base64 image data URL

  useEffect(() => {
    // Create socket once
    if (!socketRef.current) {
      socketRef.current = io(
        "https://solar-crack-detection-api.onrender.com",
        {
          transports: ["websocket"],
          reconnection: true,
          reconnectionAttempts: 5,
          reconnectionDelay: 1000,
          timeout: 20000,
        }
      );
    }

    const socket = socketRef.current;

    socket.on("connect", () => {
      console.log("✅ Socket connected:", socket.id);
    });

    socket.on("disconnect", (reason) => {
      console.log("❌ Socket disconnected:", reason);
    });

    socket.on("connect_error", (err) => {
      console.error("🚨 Socket connect error:", err.message);
    });

    // Cleanup on unmount
    return () => {
      try {
        socket.emit("stop_stream");
        socket.off("video_frame");
        socket.disconnect();
      } catch { }
      socketRef.current = null;
    };
  }, []);

  // Start/stop streaming when camCapturing toggles
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;

    if (camCapturing) {
      let cameraType = "pc"; // default

      if (devices.length > 0 && selectedDeviceId) {
        const selectedDevice = devices.find((d) => d.deviceId === selectedDeviceId);
        if (selectedDevice?.label?.toLowerCase().includes("droidcam")) {
          cameraType = "droid"; // special identifier for backend
        }
      }

      socket.emit("start_stream", { camera_type: cameraType });

      socket.on("video_frame", (payload) => {
        if (payload?.frame) {
          setLiveFrame(`data:image/jpeg;base64,${payload.frame}`);
        }
        if (typeof payload?.count === "number") {
          setLiveCrackCount(payload.count);
        }
      });
    } else {
      // stop
      try {
        socket.emit("stop_stream");
      } catch { }
      socket.off("video_frame");
      setLiveFrame("");
      setLiveCrackCount(0);
    }

    // Cleanup listeners when toggling
    return () => {
      if (socket) socket.off("video_frame");
    };
  }, [camCapturing, devices, selectedDeviceId]);

  // Handlers
  const handleTabChange = (e, newValue) => {
    setTab(newValue);
    setImageResult(null);
    setVideoResult(null);
    setCamCapturing(false);
  };

  const handleImageUpload = (e) => {
    setImage(e.target.files[0]);
    setImageResult(null);
  };

  const handleDetectImage = async () => {
    if (!image) return;
    setImageLoading(true);
    const formData = new FormData();
    formData.append("image", image);

    try {
      const res = await fetch("https://solar-crack-detection-api.onrender.com/api/detect-image", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      setImageResult(data);
    } catch (err) {
      setImageResult({ error: "Detection failed" });
    }
    setImageLoading(false);
  };

  const handleVideoUpload = (e) => {
    setVideo(e.target.files[0]);
    setVideoResult(null);
  };

  const handleDetectVideo = async () => {
    if (!video) return;
    const formData = new FormData();
    formData.append("file", video);

    try {
      const res = await fetch("https://solar-crack-detection-api.onrender.com/api/detect-video", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      setVideoResult(data);
    } catch (err) {
      setVideoResult({ error: "Detection failed" });
    }
  };

  return (
    <Box
      sx={{
        bgcolor: "#f5f6f7",
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Header */}
      <Box sx={{ bgcolor: "primary.main", color: "white", py: 3, textAlign: "center" }}>
        <Typography variant="h3" sx={{ fontWeight: 800 }}>
          Solar Cell Crack Detection
        </Typography>
        <Typography variant="h6">Industrial-grade, AI-powered Quality Assurance</Typography>
      </Box>

      {/* Tabs */}
      <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
        <Tabs value={tab} onChange={handleTabChange} centered>
          <Tab label="Image" sx={{ fontSize: 16, fontWeight: 600 }} />
          <Tab label="Video" sx={{ fontSize: 16, fontWeight: 600 }} />
          <Tab label="Webcam" sx={{ fontSize: 16, fontWeight: 600 }} />
        </Tabs>
      </Box>

      {/* Panels */}
      <Box sx={{ flex: 1, overflow: "hidden" }}>
        {/* Image Detection */}
        <TabPanel value={tab} index={0}>
          <Grid container spacing={3} justifyContent="center" alignItems="flex-start">
            <Grid size={{ xs: 12, md: 10 }}>
              <Paper
                sx={{
                  p: 4,
                  borderRadius: 3,
                  maxWidth: 1000,
                  mx: "auto",
                  textAlign: "center",
                }}
              >
                <Typography variant="h5" fontWeight={700} gutterBottom>
                  Upload Image for Detection
                </Typography>

                {/* Upload + Button */}
                <input type="file" accept="image/*" onChange={handleImageUpload} style={{ margin: "16px 0" }} />
                <Button variant="contained" onClick={handleDetectImage} disabled={!image || imageLoading} sx={{ ml: 2 }}>
                  Detect Cracks
                </Button>
                {imageLoading && <LinearProgress sx={{ mt: 2 }} />}

                <Divider sx={{ my: 3 }} />

                {/* Side by Side Layout */}
                <Grid container spacing={3}>
                  {/* Preview */}
                  <Grid size={{ xs: 12, md: 6 }}>
                    {image ? (
                      <>
                        <Typography variant="subtitle1">Preview:</Typography>
                        <img
                          src={URL.createObjectURL(image)}
                          alt="upload"
                          style={{ width: "100%", borderRadius: 10, marginTop: 12 }}
                        />
                      </>
                    ) : (
                      <Alert severity="info">Upload an image to preview</Alert>
                    )}
                  </Grid>

                  {/* Results */}
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Typography variant="h5" fontWeight={700}>
                      Detection Results
                    </Typography>
                    {!imageResult && (
                      <Alert severity="info" sx={{ mt: 2 }}>
                        Results will appear here.
                      </Alert>
                    )}
                    {imageResult?.error && (
                      <Alert severity="error" sx={{ mt: 2 }}>
                        {imageResult.error}
                      </Alert>
                    )}
                    {imageResult?.crack_detected !== undefined && (
                      <Typography
                        variant="h6"
                        color={imageResult.crack_detected ? "error" : "success"}
                        sx={{ mt: 2 }}
                      >
                        {imageResult.crack_detected
                          ? `Cracks detected: ${imageResult.details.length}`
                          : "No cracks detected"}
                      </Typography>
                    )}
                    {imageResult?.annotated_image && (
                      <img
                        src={`data:image/jpeg;base64,${imageResult.annotated_image}`}
                        alt="result"
                        style={{ width: "100%", borderRadius: 10, marginTop: 12 }}
                      />
                    )}
                  </Grid>
                </Grid>
              </Paper>
            </Grid>
          </Grid>
        </TabPanel>

        {/* Video Detection */}
        <TabPanel value={tab} index={1}>
          <Grid container spacing={3} justifyContent="center" alignItems="flex-start">
            <Grid size={{ xs: 12, md: 6 }}>
              <Paper sx={{ p: 3, borderRadius: 2 }}>
                <Typography variant="h6" fontWeight={700}>
                  Step 1: Upload video
                </Typography>
                <input type="file" accept="video/*" onChange={handleVideoUpload} style={{ margin: "12px 0" }} />
                <Button variant="contained" onClick={handleDetectVideo} disabled={!video} sx={{ ml: 2 }}>
                  Detect Cracks
                </Button>
                {video && (
                  <Box sx={{ mt: 2 }}>
                    <Typography variant="subtitle2">Preview:</Typography>
                    <video
                      src={URL.createObjectURL(video)}
                      controls
                      style={{ width: "100%", maxWidth: 450, borderRadius: 8, marginTop: 8 }}
                    />
                  </Box>
                )}
              </Paper>
            </Grid>

            <Grid size={{ xs: 12, md: 6 }}>
              <Paper sx={{ p: 3, borderRadius: 2 }}>
                <Typography variant="h6" fontWeight={700}>
                  Detection Results
                </Typography>
                {!videoResult && (
                  <Alert severity="info" sx={{ mt: 2 }}>
                    Results will appear here.
                  </Alert>
                )}
                {videoResult?.error && <Alert severity="error">{videoResult.error}</Alert>}
              </Paper>
            </Grid>
          </Grid>
        </TabPanel>

        {/* Webcam Detection (LIVE, zero-lag via WebSocket) */}
        <TabPanel value={tab} index={2}>
          <Grid container spacing={3} justifyContent="center" alignItems="flex-start">
            {/* Live Feed */}
            <Grid size={{ xs: 12, md: 6 }}>
              <Paper sx={{ p: 3, borderRadius: 2 }}>
                <Typography variant="h6" fontWeight={700}>
                  Live Crack Detection
                </Typography>
                <Button
                  variant={camCapturing ? "outlined" : "contained"}
                  color={camCapturing ? "warning" : "primary"}
                  onClick={() => setCamCapturing(!camCapturing)}
                  sx={{ mb: 2 }}
                >
                  {camCapturing ? "Stop Live Detection" : "Start Live Detection"}
                </Button>

                {/* Camera Selector */}
                {devices.length > 1 && (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2">Select Camera:</Typography>
                    <select
                      value={selectedDeviceId || ""}
                      onChange={(e) => setSelectedDeviceId(e.target.value)}

                      style={{ padding: 6, borderRadius: 6 }}
                    >

                      {devices.map((d, i) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Camera ${i}`}
                        </option>
                      ))}
                    </select>
                    <Typography variant="caption" display="block" sx={{ mt: 1 }}>
                      Tip: PC webcam is usually index 0; DroidCam USB often appears as index 1.
                    </Typography>
                  </Box>
                )}

                <Box sx={{ mb: 2 }}>
                  <Typography variant="h6">Live Cracks Detected: {liveCrackCount}</Typography>
                </Box>

                {/* Live YOLO frame (from Socket.IO) */}
                {camCapturing ? (
                  liveFrame ? (
                    <img
                      src={liveFrame}
                      alt="live-detection"
                      style={{ width: "100%", borderRadius: 10, maxWidth: 500 }}
                    />
                  ) : (
                    <Alert severity="info">Starting live stream…</Alert>
                  )
                ) : (
                  <Alert severity="info">Start detection to see live results</Alert>
                )}
              </Paper>
            </Grid>
          </Grid>
        </TabPanel>
      </Box>
    </Box>
  );
}
