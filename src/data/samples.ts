export interface SampleContract {
  id: string;
  name: string;
  blurb: string;
  flavor: "honeypot" | "rugpull" | "legit" | "experimental";
  source: string;
}

export const SAMPLES: SampleContract[] = [
  {
    id: "honeypot-token",
    name: "MoonRocketINU",
    blurb: "Buy works. Sell reverts unless you're the deployer.",
    flavor: "honeypot",
    source: `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract MoonRocketINU {
    string public name = "MoonRocketINU";
    string public symbol = "MOON";
    uint8 public decimals = 18;
    uint256 public totalSupply = 1_000_000_000 * 10**18;

    address public owner;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    mapping(address => bool) public _isExcluded;

    event Transfer(address indexed from, address indexed to, uint256 value);

    constructor() {
        owner = msg.sender;
        balanceOf[msg.sender] = totalSupply;
        _isExcluded[msg.sender] = true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        require(balanceOf[msg.sender] >= amount, "balance");
        // Honeypot: only excluded addresses can sell to LP pair
        if (to == 0x10ED43C718714eb63d5aA57B78B54704E256024E) {
            require(_isExcluded[msg.sender], "TX_BLOCKED_ANTIBOT");
        }
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        emit Transfer(msg.sender, to, amount);
        return true;
    }

    function setExcluded(address a, bool v) external {
        require(msg.sender == owner);
        _isExcluded[a] = v;
    }
}`
  },
  {
    id: "rugpull-vault",
    name: "YieldVault Pro",
    blurb: "Stake-to-earn vault with a tiny privileged drain function.",
    flavor: "rugpull",
    source: `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function transfer(address, uint256) external returns (bool);
    function transferFrom(address, address, uint256) external returns (bool);
    function balanceOf(address) external view returns (uint256);
}

contract YieldVaultPro {
    IERC20 public immutable token;
    address public admin;
    mapping(address => uint256) public deposits;
    uint256 public totalDeposits;

    constructor(address _token) {
        token = IERC20(_token);
        admin = msg.sender;
    }

    function deposit(uint256 amount) external {
        token.transferFrom(msg.sender, address(this), amount);
        deposits[msg.sender] += amount;
        totalDeposits += amount;
    }

    function withdraw(uint256 amount) external {
        require(deposits[msg.sender] >= amount, "insufficient");
        deposits[msg.sender] -= amount;
        totalDeposits -= amount;
        token.transfer(msg.sender, amount);
    }

    // "emergency rescue" — admin can drain entire contract
    function rescueTokens(address to) external {
        require(msg.sender == admin, "only admin");
        token.transfer(to, token.balanceOf(address(this)));
    }

    function setAdmin(address a) external {
        require(msg.sender == admin, "only admin");
        admin = a;
    }
}`
  },
  {
    id: "legit-staking",
    name: "SimpleStaking",
    blurb: "Vanilla staking with timelock and clear withdrawal rules.",
    flavor: "legit",
    source: `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function transfer(address, uint256) external returns (bool);
    function transferFrom(address, address, uint256) external returns (bool);
}

contract SimpleStaking {
    IERC20 public immutable stakingToken;
    uint256 public constant LOCK_PERIOD = 7 days;
    uint256 public constant REWARD_RATE = 100; // 1% per period

    struct Stake {
        uint256 amount;
        uint256 unlockAt;
    }

    mapping(address => Stake) public stakes;
    uint256 public totalStaked;

    event Staked(address indexed user, uint256 amount);
    event Unstaked(address indexed user, uint256 amount, uint256 reward);

    constructor(address _token) {
        stakingToken = IERC20(_token);
    }

    function stake(uint256 amount) external {
        require(amount > 0, "amount=0");
        require(stakes[msg.sender].amount == 0, "already staked");
        require(stakingToken.transferFrom(msg.sender, address(this), amount), "transfer failed");
        stakes[msg.sender] = Stake({ amount: amount, unlockAt: block.timestamp + LOCK_PERIOD });
        totalStaked += amount;
        emit Staked(msg.sender, amount);
    }

    function unstake() external {
        Stake memory s = stakes[msg.sender];
        require(s.amount > 0, "nothing staked");
        require(block.timestamp >= s.unlockAt, "still locked");
        uint256 reward = (s.amount * REWARD_RATE) / 10000;
        delete stakes[msg.sender];
        totalStaked -= s.amount;
        require(stakingToken.transfer(msg.sender, s.amount + reward), "transfer failed");
        emit Unstaked(msg.sender, s.amount, reward);
    }
}`
  }
];
