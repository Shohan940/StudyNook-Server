const express = require('express');
require('dotenv').config();
const { MongoClient, ObjectId } =require('mongodb');
const jose = require('jose-cjs');
const cors = require('cors')
const app = express()
const port = process.env.PORT || 8000;
const { SignJWT, jwtVerify } = require('jose-cjs');

app.use(cors());
app.use(express.json())




const client = new MongoClient(process.env.MONGO_DB);

 async function connectToMongoDB() {
  try {
      await client.connect();

    const db = client.db("room-collections");

    const myCllections = db.collection("all-rooms");

    app.get('/rooms' , async (req,res) =>{
        const cursor = myCllections.find();
        const result = await cursor.toArray();
        res.send(result);
    });

    app.get('/rooms/:id', async (req,res) =>{
      const roomsId = req.params.id;
      const query = {_id : new ObjectId(roomsId)};
      const result = await myCllections.findOne(query) 
      res.send(result);
    })

    console.log("You successfully connected to MongoDB!");
    return client;
  } catch (err) {
    console.dir(err);
  }
}

connectToMongoDB();



app.get('/', (req, res) => {
  res.send('Hello World!')
})

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`)
})