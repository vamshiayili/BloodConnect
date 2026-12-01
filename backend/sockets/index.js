import { Server } from 'socket.io';
import User from '../models/User.js';
import BloodBank from '../models/BloodBank.js';
import Hospital from '../models/Hospital.js';
import EmergencyRequest from '../models/EmergencyRequest.js';
import { verifyToken } from '../utils/jwt.js';

let ioInstance = null;

export function initSocket(httpServer, corsOrigin) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: corsOrigin,
      credentials: true
    }
  });

  // Authenticate every socket handshake via JWT
  ioInstance.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization;
      const token =
        socket.handshake.auth?.token ||
        (authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null);

      if (!token) {
        return next(new Error('Authentication token required for real-time updates'));
      }

      const decoded = verifyToken(token);
      const user = await User.findById(decoded.sub);
      if (!user || user.isSuspended) {
        return next(new Error('Unauthorized or suspended account'));
      }

      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Invalid or expired socket token'));
    }
  });

  ioInstance.on('connection', async (socket) => {
    const userId = socket.user._id.toString();
    socket.join(`user:${userId}`);
    socket.join(`role:${socket.user.role}`);

    // Join institutional rooms if user belongs to a blood bank or hospital
    if (socket.user.role === 'blood_bank') {
      const bank = await BloodBank.findOne({
        $or: [{ ownerUser: socket.user._id }, { staffUsers: socket.user._id }]
      }).select('_id');
      if (bank) {
        socket.join(`bloodBank:${bank._id.toString()}`);
      }
    }

    if (socket.user.role === 'hospital') {
      const hospital = await Hospital.findOne({
        $or: [{ ownerUser: socket.user._id }, { staffUsers: socket.user._id }]
      }).select('_id');
      if (hospital) {
        socket.join(`hospital:${hospital._id.toString()}`);
      }
    }

    // Allow authorized users to subscribe to live updates for a specific request
    socket.on('request:subscribe', async (requestId) => {
      try {
        if (!requestId) return;
        const reqDoc = await EmergencyRequest.findById(requestId);
        if (!reqDoc) return;

        const isAdmin = socket.user.role === 'admin';
        const isRequester = reqDoc.requester.toString() === userId;
        const isResponder = reqDoc.donorResponses.some(
          (d) => d.donorUser.toString() === userId
        );
        let isAuthorizedBank = false;
        if (socket.user.role === 'blood_bank') {
          const bank = await BloodBank.findOne({
            $or: [{ ownerUser: socket.user._id }, { staffUsers: socket.user._id }]
          }).select('_id');
          if (bank) {
            isAuthorizedBank = reqDoc.bloodBankConfirmations.some(
              (b) => b.bloodBank.toString() === bank._id.toString()
            );
          }
        }

        if (isAdmin || isRequester || isResponder || isAuthorizedBank) {
          socket.join(`request:${requestId}`);
        }
      } catch {
        // Ignore malformed request room subscriptions
      }
    });

    socket.on('request:unsubscribe', (requestId) => {
      if (requestId) {
        socket.leave(`request:${requestId}`);
      }
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function emitToUser(userId, event, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${userId.toString()}`).emit(event, payload);
}

export function emitToRole(role, event, payload) {
  if (!ioInstance || !role) return;
  ioInstance.to(`role:${role}`).emit(event, payload);
}

export function emitToBloodBank(bloodBankId, event, payload) {
  if (!ioInstance || !bloodBankId) return;
  ioInstance.to(`bloodBank:${bloodBankId.toString()}`).emit(event, payload);
}

export function emitToRequest(requestId, event, payload) {
  if (!ioInstance || !requestId) return;
  ioInstance.to(`request:${requestId.toString()}`).emit(event, payload);
}
