const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();

app.use(cors());
app.use(express.json());

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false
    }
});

// Create table automatically
(async () => {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS leaderboard (
            id SERIAL PRIMARY KEY,
            username VARCHAR(30) UNIQUE NOT NULL,
            score INT NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);

    console.log("Database Ready");
})();

// Submit Score
app.post("/api/submit-score", async (req, res) => {
    try {

        let { username, score } = req.body;

        username = String(username || "").trim();
        score = parseInt(score);

        if (!username)
            return res.status(400).json({
                success: false,
                message: "Username required"
            });

        if (isNaN(score))
            return res.status(400).json({
                success: false,
                message: "Invalid score"
            });

        // Update only if new score is higher
        await pool.query(`
            INSERT INTO leaderboard(username,score)
            VALUES($1,$2)
            ON CONFLICT(username)
            DO UPDATE SET score =
            GREATEST(leaderboard.score, EXCLUDED.score);
        `,[username,score]);

        // Find player's rank
        const rankResult = await pool.query(`
            SELECT rank FROM (
                SELECT username,
                score,
                RANK() OVER (ORDER BY score DESC) rank
                FROM leaderboard
            ) t
            WHERE username=$1
        `,[username]);

        res.json({
            success:true,
            rank:rankResult.rows[0]?.rank || null
        });

    } catch(err){
        console.error(err);
        res.status(500).json({
            success:false
        });
    }
});

// Leaderboard
app.get("/api/leaderboard", async (req,res)=>{

    try{

        const result=await pool.query(`
            SELECT username,
            score,
            RANK() OVER (ORDER BY score DESC) rank
            FROM leaderboard
            ORDER BY score DESC
            LIMIT 100;
        `);

        res.json(result.rows);

    }catch(err){

        console.error(err);

        res.status(500).json([]);
    }

});

const PORT=process.env.PORT||3000;

app.listen(PORT,()=>{
    console.log("Server Running on "+PORT);
});
