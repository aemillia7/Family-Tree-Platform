FROM node:22-alpine

WORKDIR /app

# Copy package.json and install dependencies
COPY package.json package-lock.json ./
RUN npm install

# Copy the rest of the frontend code
COPY . .

# Expose the Vite development port
EXPOSE 5173

# Start the dev server exposed to the network
CMD ["npm", "run", "dev", "--", "--host"]