const { Server } = require('socket.io');
const env = require('./config/env');
const User = require('./models/User');
const { parseCookieHeader, resolveUserFromToken } = require('./middleware/auth');
const { processUserMessage } = require('./services/chatService');

function attachSocketServer(httpServer) {
  const io = new Server(httpServer, {
    maxHttpBufferSize: 1e7,
    cors: {
      origin: env.clientOrigins,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookieHeader(socket.handshake.headers?.cookie || '');
      const token = socket.handshake.auth?.token || cookies.token;
      const user = await resolveUserFromToken(token);
      if (!user) {
        return next(new Error('Unauthorized'));
      }
      socket.data.userId = user._id.toString();
      return next();
    } catch (err) {
      return next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const userRoom = `user:${socket.data.userId}`;
    socket.join(userRoom);

    socket.on('chat:send', async (payload = {}, ack) => {
      const { conversationId, content, images, category, language, mode, clientTempId } = payload;

      socket.emit('chat:typing', {
        conversationId: conversationId || null,
        isTyping: true,
      });

      try {
        const user = await User.findById(socket.data.userId);
        if (!user) {
          throw new Error('User session no longer exists.');
        }

        const result = await processUserMessage({
          user,
          conversationId,
          content,
          images,
          category,
          language,
          mode,
          onDelta: (delta) => {
            socket.emit('chat:delta', {
              conversationId: conversationId || null,
              delta,
              clientTempId,
            });
          },
        });

        io.to(userRoom).emit('chat:message', {
          ...result,
          clientTempId,
        });

        if (typeof ack === 'function') {
          ack({ ok: true, ...result });
        }
      } catch (err) {
        const errorMessage = err.message || 'Failed to generate response.';
        socket.emit('chat:error', {
          error: errorMessage,
          conversationId: conversationId || null,
          clientTempId,
        });
        if (typeof ack === 'function') {
          ack({ ok: false, error: errorMessage });
        }
      } finally {
        socket.emit('chat:typing', {
          conversationId: conversationId || null,
          isTyping: false,
        });
      }
    });
  });

  return io;
}

module.exports = {
  attachSocketServer,
};
