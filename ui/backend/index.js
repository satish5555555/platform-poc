const express = require('express');
const bodyParser = require('body-parser');
const { spawn } = require('child_process');
const path = require('path');

const app = express();
app.use(bodyParser.json());

app.post('/provision/aws-vpc', (req, res) => {
  const { name, cidr } = req.body;
  if (!name || !cidr) return res.status(400).json({ error: 'name, cidr required' });

  const yaml = `apiVersion: xinfra.example.org/v1
kind: CompositeVPC
metadata:
  name: ${name}
spec:
  forProvider:
    cidrBlock: "${cidr}"`;

  const k = spawn('kubectl', ['apply', '-f', '-']);
  let out = '', err = '';
  k.stdin.write(yaml);
  k.stdin.end();
  k.stdout.on('data', d => out += d.toString());
  k.stderr.on('data', d => err += d.toString());
  k.on('close', code => {
    if (code === 0) res.json({ status: 'applied', output: out.trim() });
    else res.status(500).json({ status: 'error', err });
  });
});

app.use('/', express.static(path.join(__dirname, '..', 'frontend')));

const port = 4000;
app.listen(port, () => console.log(`✅ UI running at http://localhost:${port}`));
