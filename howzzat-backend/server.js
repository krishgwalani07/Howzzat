const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// 1. Broad CORS configuration to stop network blocks
app.use(cors({
    origin: '*',
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type']
}));

// 2. Safe parsing middleware with expanded limits to prevent body-parser errors
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// 3. Database Connection Configuration Pool
const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'howzzat_college_db',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// GET Route
app.get('/api/teams', async (req, res) => {
    try {
        const [teams] = await pool.query('SELECT * FROM teams ORDER BY created_at DESC');
        const formattedTeams = teams.map(team => ({
            teamName: team.team_name,
            department: team.department,
            captainName: team.captain_name,
            contactNumber: team.contact_number,
            emailAddress: team.email,
            roster: team.roster ? team.roster.split('\n') : [] 
        }));
        res.json({ success: true, teams: formattedTeams });
    } catch (error) {
        console.error('❌ GET /api/teams Error:', error.message);
        res.status(500).json({ success: false, message: error.message });
    }
});

// POST Route with highly defensive parsing
app.post('/api/teams', async (req, res) => {
    console.log('📥 Raw data package received from React:', req.body);
    
    // Fallbacks in case React uses slightly different variable keys
    const teamName = req.body.teamName || req.body.team_name || '';
    const department = req.body.department || '';
    const captainName = req.body.captainName || req.body.captain_name || '';
    const contactNumber = req.body.contactNumber || req.body.contact_number || '';
    const emailAddress = req.body.emailAddress || req.body.email || '';
    const roster = req.body.roster || [];

    // Validation
    if (!teamName || !department || !captainName || !emailAddress) {
        console.log('⚠️ Missing Fields Details:', { teamName, department, captainName, emailAddress });
        return res.status(400).json({ success: false, message: 'Missing critical registration data.' });
    }

    try {
        // Format Roster safely into text block
        let rosterText = '';
        if (Array.isArray(roster)) {
            rosterText = roster.join('\n');
        } else if (typeof roster === 'string') {
            rosterText = roster;
        }

        const insertQuery = `
            INSERT INTO teams (team_name, department, captain_name, contact_number, email, roster)
            VALUES (?, ?, ?, ?, ?, ?)
        `;

        await pool.query(insertQuery, [
            String(teamName).trim(), 
            String(department).trim(), 
            String(captainName).trim(), 
            String(contactNumber).trim(), 
            String(emailAddress).trim(), 
            rosterText
        ]);

        console.log(`✅ Success! Team "${teamName}" successfully saved to MySQL database.`);
        return res.status(201).json({ success: true, message: 'Team successfully registered.' });

    } catch (error) {
        console.error('❌ Database SQL Execution Error:', error.message);
        return res.status(500).json({ success: false, message: error.message });
    }
});

// Start listening
app.listen(PORT, () => {
    console.log(`🚀 Howzzat local backend running safely on port ${PORT}`);
});

// Fallback error catchers to keep terminal alive
process.on('unhandledRejection', (reason, promise) => {
    console.error('❌ Background Unhandled Rejection:', reason);
});
process.on('uncaughtException', (error) => {
    console.error('❌ Background Uncaught Exception:', error.message);
});