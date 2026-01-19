// server.js (Versão Supabase)
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 3000;
const SECRET_KEY = "segredo_super_secreto_do_luckstake"; 

// Conexão com Supabase
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

app.use(cors());
app.use(bodyParser.json());

// --- ROTAS ---

app.get('/', (req, res) => {
    res.send('Backend LuckStake Online via Render+Supabase!');
});

// Registro
app.post('/api/register', async (req, res) => {
    const { username, email, password } = req.body;
    
    // Inserir no Banco de Dados
    const { data, error } = await supabase
        .from('users')
        .insert([{ username, email, password, balance: 500 }])
        .select()
        .single();

    if (error) {
        return res.status(400).json({ error: "Erro ao criar conta (Email já existe?)" });
    }

    const token = jwt.sign({ id: data.id }, SECRET_KEY);
    res.json({ token, user: data });
});

// Login
app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;
    
    // Buscar no Banco
    const { data: user, error } = await supabase
        .from('users')
        .select('*')
        .eq('email', email)
        .eq('password', password) // Nota: Em produção real use bcrypt para hash!
        .single();

    if (error || !user) {
        return res.status(401).json({ error: "Credenciais inválidas" });
    }

    const token = jwt.sign({ id: user.id }, SECRET_KEY);
    res.json({ token, user });
});

// Pegar dados do usuário (ME)
app.get('/api/me', async (req, res) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ error: "Token ausente" });

    try {
        const decoded = jwt.verify(token, SECRET_KEY);
        
        // Buscar dados atualizados do banco
        const { data: user, error } = await supabase
            .from('users')
            .select('*')
            .eq('id', decoded.id)
            .single();

        if (error) throw error;
        res.json(user);
    } catch (err) {
        res.status(403).json({ error: "Token inválido" });
    }
});

// Jogo DICE
app.post('/api/game/dice', async (req, res) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: "Logue para jogar" });

    try {
        const decoded = jwt.verify(token, SECRET_KEY);

        // 1. Pegar saldo atual do banco
        const { data: user } = await supabase.from('users').select('*').eq('id', decoded.id).single();

        const { betAmount, mode, target } = req.body;
        if (user.balance < betAmount) return res.status(400).json({ error: "Saldo insuficiente" });

        // 2. Lógica do Jogo
        const result = Math.random() * 100;
        let won = false;
        if (mode === 'under' && result < target) won = true;
        if (mode === 'over' && result > target) won = true;

        let newBalance = Number(user.balance) - Number(betAmount);
        let profit = 0;

        if (won) {
            const chance = mode === 'under' ? target : (100 - target);
            const multiplier = 99 / chance;
            profit = betAmount * multiplier;
            newBalance += profit;
        }

        // 3. ATUALIZAR O BANCO (O mais importante!)
        await supabase
            .from('users')
            .update({ balance: newBalance })
            .eq('id', user.id);

        res.json({
            won,
            result: result.toFixed(2),
            newBalance,
            profit: won ? profit - betAmount : -betAmount
        });

    } catch (err) {
        console.log(err);
        res.status(500).json({ error: "Erro interno no servidor" });
    }
});

app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});