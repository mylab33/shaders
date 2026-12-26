// Only the socket signals remote changes. HTTP persists the authoritative revision.
export function liveChannel({session, onStatus, onRevision, onPose}) {
  let socket, endpoint, retry, lastPose=0, delay=500;

  function disconnect() {
    clearTimeout(retry);
    const old=socket;
    socket=null;
    old?.close();
    onPose(null);
    onStatus(false);
  }

  function connect() {
    if (!endpoint || socket || !navigator.onLine) return;
    clearTimeout(retry);
    const ws=socket=new WebSocket(endpoint);
    ws.onopen=()=>ws.send(JSON.stringify({session}));
    ws.onmessage=event=>{
      if (socket!==ws) return;
      const data=JSON.parse(event.data);
      if (data.type==='sync') {
        delay=500;
        onStatus(true);
        onRevision();
      } else if (data.type==='pose') onPose(data);
    };
    ws.onclose=()=>{
      if (socket!==ws) return;
      disconnect();
      if (endpoint) {
        retry=setTimeout(connect,delay);
        delay=Math.min(delay*2,10000);
      }
    };
  }

  window.addEventListener('offline',disconnect);
  window.addEventListener('online',connect);
  window.addEventListener('pagehide',disconnect);
  window.addEventListener('pageshow',connect);
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) connect(); });

  return {
    open(path) {
      endpoint=new URL(path,location.href);
      endpoint.protocol=location.protocol==='https:'?'wss:':'ws:';
      connect();
    },
    close() {
      endpoint=null;
      disconnect();
    },
    pose(id,transform) {
      if (socket?.readyState!==WebSocket.OPEN || socket.bufferedAmount>4096) return;
      const now=performance.now();
      if (now-lastPose<32) return;
      lastPose=now;
      socket.send(JSON.stringify({type:'pose',id,...transform}));
    }
  };
}
