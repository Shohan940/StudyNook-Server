const express = require("express");
require("dotenv").config();

const { MongoClient, ObjectId } = require("mongodb");
const cors = require("cors");

const jose = require("jose-cjs");
const { jwtVerify, createRemoteJWKSet } = require("jose-cjs");

const app = express();
const port = process.env.PORT || 8000;

app.use(cors());
app.use(express.json());

const verifyToken = async (req, res, next) => {
  const { authorization } = req.headers;
  const token = authorization?.split(" ")[1];
  console.log(token);
  if (!token) {
    return res.status(401).json({ message: "Unauthorization sohan" });
  }
  try {
    const JWKS = createRemoteJWKSet(
      new URL(`${process.env.CLIENT_SIDE_URL}/api/auth/jwks`),
    );
    const { payload } = await jwtVerify(token, JWKS);
    // console.log("Token Verified Successfully!");
    // console.log("User Payload:", payload);
    console.log("JWT Payload:", payload);
    req.user = payload;
    next();
  } catch (error) {
    console.error("Token validation failed:", error);

    return res.status(401).json({
      message: "Unauthorized",
    });
  }
};

const client = new MongoClient(process.env.MONGO_DB);

async function connectToMongoDB() {
  try {
    await client.connect();

    const db = client.db("room-collections");

    const myCllections = db.collection("all-rooms");
    const bookingsCollection = db.collection("bookings");

    app.get("/rooms", async (req, res) => {
      const cursor = myCllections.find();
      const result = await cursor.toArray();
      res.send(result);
    });

    app.get("/rooms/:id", async (req, res) => {
      const roomsId = req.params.id;
      const query = { _id: new ObjectId(roomsId) };
      const result = await myCllections.findOne(query);
      res.send(result);
    });

    app.post("/rooms",verifyToken, async (req, res) => {
      const newRoom = req.body;
      const result = await myCllections.insertOne(newRoom);
      res.send(result);
    });

    app.get("/my-rooms/:userId", async (req, res) => {
      const userId = req.params.userId;

      const result = await myCllections
        .find({ "owner.userId": userId })
        .toArray();

      res.send(result);
    });

    app.patch("/rooms/:id",verifyToken, async (req, res) => {
      const { id } = req.params;
      const updatedRoom = req.body;

      const result = await myCllections.updateOne(
        {
          _id: new ObjectId(id),
          "owner.userId": updatedRoom.owner.userId,
        },
        {
          $set: {
            name: updatedRoom.name,
            price: updatedRoom.price,
            floor: updatedRoom.floor,
            capacity: updatedRoom.capacity,
            image: updatedRoom.image,
            description: updatedRoom.description,
            amenities: updatedRoom.amenities,
          },
        },
      );

      res.send({ success: result.modifiedCount > 0 });
    });

    app.post("/bookings",verifyToken, async (req, res) => {
      const { roomId, userId, bookingDate, startTime, duration } = req.body;

      const room = await myCllections.findOne({
        _id: new ObjectId(roomId),
      });

      const bookings = await bookingsCollection
        .find({
          roomId,
          bookingDate,
          status: "confirmed",
        })
        .toArray();

      const start =
        Number(startTime.split(":")[0]) * 60 + Number(startTime.split(":")[1]);

      const end = start + Number(duration) * 60;

      const isBooked = bookings.some((booking) => {
        const oldStart =
          Number(booking.startTime.split(":")[0]) * 60 +
          Number(booking.startTime.split(":")[1]);

        const oldEnd = oldStart + Number(booking.duration) * 60;

        return start < oldEnd && end > oldStart;
      });

      if (!room || isBooked) {
        return res.send({ success: false });
      }

      const booking = {
        roomId,
        roomName: room.name,
        roomImage: room.image,
        userId,
        bookingDate,
        startTime,
        duration: Number(duration),
        hourlyPrice: Number(room.price),
        totalPrice: Number(room.price) * Number(duration),
        status: "confirmed",
        createdAt: new Date(),
      };

      await bookingsCollection.insertOne(booking);

      res.send({ success: true });
    });

    app.delete("/rooms/:id",verifyToken, async (req, res) => {
      const { id } = req.params;
      const { userId } = req.body;

      const result = await myCllections.deleteOne({
        _id: new ObjectId(id),
        "owner.userId": userId,
      });

      res.send({ success: result.deletedCount > 0 });
    });

    app.get("/my-bookings/:userId", async (req, res) => {
      try {
        const userId = req.params.userId;

        const result = await bookingsCollection
          .find({ userId: userId })
          .sort({ createdAt: -1 })
          .toArray();

        res.send(result);
      } catch (error) {
        console.error("My Bookings Error:", error);

        res.status(500).send({
          message: "Failed to fetch your bookings.",
        });
      }
    });

    app.patch("/bookings/:id", async (req, res) => {
      const { id } = req.params;
      const { userId } = req.body;

      const result = await bookingsCollection.updateOne(
        { _id: new ObjectId(id), userId, status: "confirmed" },
        { $set: { status: "cancelled" } },
      );

      res.send({ success: result.modifiedCount > 0 });
    });

    console.log("You successfully connected to MongoDB!");
  } catch (error) {
    console.error("MongoDB Connection Error:", error);
  }
}

connectToMongoDB();

app.get("/", (req, res) => {
  res.send("Hello World!");
});

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
